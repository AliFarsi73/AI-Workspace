# Independent browser and content validation

The independent validator, `/root/product_validator`, authored these cases from the approved brief before inspecting the app. Use synthetic language and audio samples and a fresh, isolated browser context on the mock candidate. The project approval covers local checks and a private preview at a $0 budget.

| Case | Expected outcome | Evidence |
| --- | --- | --- |
| C01 Immediate entry | A fresh browser reaches German scenario and level selection and can start the preparation exercise without registration. | First-load browser smoke |
| C02 Preparation | Each scenario and level has an answerable practice question, accepts a correct answer, and gives a useful response to an incorrect answer where applicable. | Six-case matrix |
| C03 Three goals at two levels | The colleague dialogue lets a learner ask for instructions and confirm understanding. The teacher dialogue addresses the child's situation and agrees a next step. The telephone dialogue covers the reason, proposed time, and final confirmation. Each runs across multiple turns at A2 and B1. | Six-case matrix and source review |
| C04 Independent reveals | AI reply text and Persian assist start hidden and can be revealed independently. Persian is available on exercises and feedback too. Check correct direction and language attributes in rendered content. | Browser DOM assertions |
| C05 Conversational help | Replay and simplification preserve progress. The app tells learners how to reply again when a recording is unusable, and a denied mic can fall back to a safe, clearly marked practice input. | Browser recovery cases |
| C06 Feedback timing and grounding | Before finishing, no assessment appears. After finishing, a positive observation and at most two meaningful corrections appear in simple German. Any correction quotes a submitted learner utterance. No pronunciation score appears. | Browser completion cases and content review |
| C07 Voice and privacy | Browser capture starts on explicit action and can stop. Mock behavior is clearly identified. Page requests remain local, and storage and requests contain no learner media or durable learner transcript. | Headless Chromium with synthetic mic; page-request and storage capture |
| C08 Responsive and accessible flow | German labels are meaningful, buttons work from the keyboard, changes are exposed to assistive technology where relevant, and controls and translations fit the mobile viewport. | Desktop keyboard and mobile Chromium emulation |
| C09 Budget boundary | No deployed or live service is needed to reproduce the mock app. Browser requests do not leave the local test origin. | Runtime capture and read-only review of the server entrypoint |
| C10 Restart | Return to the scenario picker and start another scenario without retaining the previous turn, reveal, or assessment state. If completion is saved, persist only scenario/level markers. | Browser restart and storage assertions |

Real-device microphone and spoken playback on iOS Safari and Android Chrome, audible speech quality, and any live AI inference, language recognition, or paid-service quota remain separate validation gates. Linux Chromium emulation provides controlled functional coverage for layout and fake audio only. Automated accessibility checks can expose missing semantics but cannot replace a screen-reader review.

## Reproduce

Run from the project directory with Node 24, an available Playwright library, and Chromium. The browser test starts and stops its own loopback server and blocks off-origin requests from test pages.

```sh
node --test validation/*.test.mjs
VALIDATION_SLICE=colleague node --test validation/*.test.mjs
```

Set `VALIDATION_PORT` when 3102 is in use, or `CHROMIUM_PATH` when Chromium is installed elsewhere. No live credentials, cloud deploy, or new package installation is needed for these checks.

## Independent review evidence

Full integrated run on Node 24.22.3 and Chromium 156.0.8078.79 passed all 16 tests, counting 12 browser and API cases and the content suite with its three scenario subtests.

| Check | Result and coverage |
| --- | --- |
| First coworker slice | Four browser/API cases passed against the one-scenario server. A2 completed from keyboard-operable controls and B1 completed with an iPhone 13 viewport profile in Chromium. |
| Integrated content and paths | All three scenarios completed at A2 and B1, with useful preparation feedback, level-specific task closure, explicit post-dialogue feedback, grounded correction quotes, independently hidden German/Persian conversation text, and appropriate revealed Persian language and direction. Completion markers held scenario and level only. Restart cleared the prior run's preparation and feedback. |
| Capture and playback | Chromium's MediaRecorder handled a synthetic mic source. A short attempt produced a retry; a longer attempt released both media streams and offered an editable, clearly simulated transcript. Request inspection found no audio upload. Denied microphone access had an announced recovery and allowed the demo sample to advance. Chromium decoded and advanced the offline MP3 for the main prompt, replay, and simplified prompt. HTTP checks covered all 36 fixtures and verified range delivery. A browser voice stub confirmed local German preference and bundled audio fallback after an on-device synthesis error. |
| Boundaries and basic accessibility | Browser flow made zero off-origin requests, with a same-origin CSP, a microphone permission policy, and no-cache responses. Tests covered invalid turn and scenario IDs, blank input, oversized requests, keyboard-activated controls, focus advance after final reply, live status semantics, and viewport fit. |
| Review findings and rechecks | Reproduced misleading specific praise for completed turns with one recognizable source and unrelated answers. The engineer conditioned specific praise on a complete matching scripted path, and the independent API regression now passes. The designer revised two teacher B1 phrases and the last appointment B1 simplification, then bilingual structural checks were rerun. Local device voice ordering and final-turn focus were aligned with the approved plan and rechecked. |

Still needed before any live pilot are real iOS Safari and Android Chrome microphone and speaker tests, perceptual listening on target devices, human fluent German–Persian review, and a real screen-reader pass. The independent automated run covers the mock integration, with no live recognition or inference and no local implementation of a production aggregate spending quota.
