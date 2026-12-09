# Sprechraum mock preview

Sprechraum is a German speaking-practice demo for Persian speakers at A2 and B1. Its three lessons cover work, school, and arranging an appointment. Each offers an interactive preparation question, three spoken prompts with replay and simpler variants, separate German text and Persian reveals, and feedback after the conversation. Completion markers stay in the current browser.

## Run locally

Requires Node.js 20 or newer. From this directory:

```sh
node server.mjs
```

Open `http://127.0.0.1:3000`. Set `PORT` to change the port. The server defaults to loopback. For an authorized private Cloud preview, set `HOST=0.0.0.0` and use the assigned HTTPS route. A secure browser context is required for microphone capture.

For repository-defined contributor checks:

```sh
node --test mock-service.test.mjs
node --check app.js
```

With the preview server running and Playwright installed or supplied by the development host, run the contributor smoke test with `node browser-smoke.cjs`. Set `SMOKE_URL` for a different URL and `CHROMIUM_PATH` if system Chromium is elsewhere. The test deliberately disables local speech discovery so it can observe real MP3 playback independently of the test host's voices.

## Demo behavior

- **Antwort anhören** first tries a local German device voice. Bundled offline speech is available for every main and simplified prompt if the device has no usable local German voice.
- The submitted **Beispielantwort** follows a scripted branch. The microphone control exercises local browser recording and a basic signal check. Audio blobs are discarded in the browser. The visibly labeled simulated transcript can be accepted or edited. The app does not infer a transcript from learner audio in this preview.
- Feedback quotes only examples actually accepted into the dialogue. Other wording gets generic encouragement without invented corrections. Audio and conversation text are never written to browser storage. The server handles per-request text in memory and has no learner or progress database.
- The mock service uses deterministic lesson fixtures and no provider credentials. Live speech recognition, open-ended language generation, hosted playback, and paid quota enforcement belong to a separately approved live phase.

## Offline audio provenance

The 36 MP3s in `audio/` are synthesized from the project's original main and simplified German prompts. The lead used Debian-signed eSpeak NG 1.52.0 with the German `de+f2` voice (A2 150 wpm and B1 165 wpm) and encoded to 32 kb/s MP3 with ffmpeg. Only generated audio is shipped. The preview has no synthesis runtime dependency.

Each file is named `<scenario>-<level lowercase>-<1-based turn>-<main|help>.mp3`. Regenerate the corresponding files if their German text changes. The server supports single byte ranges so mobile browsers can request audio segments. Physical iOS Safari and Android Chrome capture and playback remain device checks.
