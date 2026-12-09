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

With the preview server running and Playwright installed or supplied by the development host, run the contributor smoke test with `node browser-smoke.cjs`. Set `SMOKE_URL` for a different URL and `CHROMIUM_PATH` if system Chromium is elsewhere.

## Practice, examples, and audio

- **Stimmen** compares three local German neural TTS profiles on the same text. Thorsten is the current course voice. Main and simpler prompts use bundled MP3s for consistent playback across devices.
- After an incorrect preparation choice, the app explains why it does not fit, shows a suitable German answer and offers Persian translation separately. The app describes what must happen before disabled controls become available.
- Dialogues offer answer selection, a typed attempt, and a guided example. They advance through an authored sequence with context-specific acknowledgments. Typed replies are checked against prepared variants. Unsupported wording stays on the current turn even when a real conversation partner might understand it.
- Only a full set of checked own text answers earns a completion marker. Guided choices and examples can complete the walkthrough without earning that marker. Corrections quote only accepted own text. Completion means the preview recognized the supported answers, rather than assessing real speaking proficiency.
- The microphone control records and replays local audio. It does not transcribe spoken words or advance the lesson. Audio and conversation text are never written to browser storage. The server handles per-request text in memory and has no learner or progress database.

See [voice research and provenance](voice/README.md) for synthesis options, the selection and comparisons. The separate gated Workers AI path is implemented but stays disabled by default. See the [private live pilot handoff](live-pilot.md) for configuration, cost safeguards, and activation approvals.
