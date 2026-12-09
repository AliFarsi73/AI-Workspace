"""Private loopback adapter for the Sprechraum Worker. Start only with approval."""
import hmac
import io
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Lock
import wave

MAX_BODY = 4096
MAX_AUDIO = 1_500_000


def serve():
    token = os.environ.get("LIVE_TTS_SECRET", "")
    model_path = os.environ.get("PIPER_MODEL_PATH", "")
    if len(token) < 32 or not model_path:
        raise SystemExit("Set LIVE_TTS_SECRET and PIPER_MODEL_PATH before starting.")

    from piper_tts import PiperVoice, SynthesisConfig

    voice = PiperVoice.load(model_path)
    busy = Lock()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def setup(self):
            self.request.settimeout(8)
            super().setup()

        def respond(self, status, data=b"", content_type="application/json"):
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(data)

        def do_POST(self):
            if self.path != "/speech":
                return self.respond(404)
            auth = self.headers.get("Authorization", "")
            if not hmac.compare_digest(auth.encode(), ("Bearer " + token).encode()):
                return self.respond(403)
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= MAX_BODY or self.headers.get_content_type() != "application/json":
                    return self.respond(413)
                value = json.loads(self.rfile.read(size))
                text = value.get("text") if isinstance(value, dict) else None
                if not isinstance(text, str) or not text.strip() or len(text) > 420:
                    return self.respond(400)
            except (ValueError, UnicodeError, OSError):
                return self.respond(400)

            if not busy.acquire(blocking=False):
                return self.respond(429)
            try:
                result = io.BytesIO()
                with wave.open(result, "wb") as target:
                    voice.synthesize_wav(text, target, SynthesisConfig(sentence_silence=0.15))
                audio = result.getvalue()
                if not 44 < len(audio) <= MAX_AUDIO:
                    return self.respond(502)
            except Exception:
                return self.respond(502)
            finally:
                busy.release()
            return self.respond(200, audio, "audio/wav")

    port = int(os.environ.get("PIPER_PORT", "3021"))
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as server:
        server.serve_forever()


if __name__ == "__main__":
    serve()
