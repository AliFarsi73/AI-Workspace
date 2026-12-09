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

Set `VALIDATION_PORT` to request a specific loopback port, or `CHROMIUM_PATH` when Chromium is installed elsewhere. No live credentials, cloud deploy, or new package installation is needed for these checks.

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

## Learner acceptance recheck

The sponsor rejected the initial preview after using it as a learner. The initial QA verified decoder progress and exercise mechanics. Its completion tests used scripted examples and missed the difference between reaching the last screen and correctly performing a communication task.

### Baseline walkthrough on commit `8b6b2e6`

A fresh Chromium session reproduced these issues before contributor revisions:

- **Audio quality.** The offline prompt decoded and played, which confirmed availability only. The sponsor found the eSpeak NG voice robotic. The validator's runtime does not expose audible input to the model, so browser playback, file measurements, and generation provenance will supplement the sponsor's actual listening check.
- **Preparation.** Choosing the pause question in a colleague task showed only a generic invitation to try again. It supplied neither the reason that the response did not fit nor a correct German model with on-demand Persian.
- **Discoverability.** “Antwort prüfen” and “Gespräch starten” appeared disabled before their prerequisites. Both lacked an associated explanation on inspection.
- **Response realism.** The dialog offered a sample answer or simulated microphone transcription. It did not let a learner immediately attempt and check an answer without the recording step. Partner turns advanced by step number.
- **False success.** Editing three recorded-turn examples to “Mars ist rot.”, “Banane Banane Banane.”, and “Im Winter friert es.” advanced every dialogue turn. The app presented a positive feedback panel and persisted `[{ "id": "colleague", "level": "A2" }]` as completed practice.

### Revised acceptance checks

| Case | Expected learner experience |
| --- | --- |
| R01 Explain practice feedback | Every preparation choice gets a concrete German explanation. Incorrect feedback supplies the correct model and an on-demand Persian reveal. The learner can retry and unlock the conversation. |
| R02 Explain prerequisites | Disabled actions state the missing prerequisite nearby in German. Where the button has an accessible description, it identifies the same reason. Meaningful next actions are keyboard-operable. |
| R03 Clarify capabilities | The practice path identifies local checking and the limit on free-form understanding. The guided demonstration has explicit labels at entry, while answering, and at its outcome. The dialogue distinguishes a checked choice, a checked text response, and an explicitly demonstrated example. History credit requires a full set of verified learner-entered responses meeting the scoped criteria. Demo-only activity cannot become learner progress. |
| R04 Reject false success | Off-topic, meaningless, empty, and negated near-miss answers leave the current round unchanged and give actionable feedback. A wrong choice gets a targeted explanation. Invalid or incomplete inputs cannot produce a successful result or history marker. Correct answers still progress, and feedback quotes only actually accepted learner text. |
| R05 Partner turn quality | A2 and B1 at all three settings have distinct realistic goals, coherent role register, clear recovery guidance and a relevant acknowledgment of the preceding accepted action. The scripted continuation and final feedback visibly match the interaction. |
| R06 Voice compare | Three distinct, same-language German samples decode and advance in Chromium. Standard and simplified scenario prompts play through the selected approved voice route. Check shared displayed script, file paths, duration, and decoded signal. Human listening determines perceived naturalness and intelligibility. |
| R07 Accessibility and privacy | Verify keyboard paths, visible focus, live status semantics and independent German/Persian reveals in mobile emulation. Browser requests stay within the local origin, microphone audio remains local, and storage remains limited to justified progress and voice choice. |

### Revised independent outcome

The integrated run passed **18 of 18** cases in Node and Chromium, including all six learner-written end-to-end paths and the separate guided path. The validator repeated the preparation-to-feedback sequence at phone viewport sizes as well as on desktop. B1 tests used a Chromium mobile device profile. Results apply to the offline acceptance candidate.

- **Usability.** The app explained which preparation action unlocked the conversation. A checked distractor received an explanation, a correct German model, and a Persian reveal. The learner could retry via the same control and change response mode during practice. Guided demos supplied phrasing examples and a truthful result without storing learner achievement. The tested upgrade ignored the former preview's erroneous legacy history markers.
- **Education and realism.** The reading-order review traced all six dialogues from role and goal through the appropriate close. Everyday informal colleague requests and formal teacher and workshop turns used distinct tasks, with B1 adding a constraint, negotiation, or conditional plan. Peer review surfaced a duplicate colleague acknowledgment, which was removed before the final test. All 18 turn positions rejected unrelated, repetitive, blank and negated near-match inputs through the local service. Follow-ups remained scripted and appropriate to the checked goal. Accepted typed phrases can be copied from a given model and support practice credit only. The preview does not demonstrate independent mastery, open-ended understanding, or speech assessment.
- **Accessibility.** Tested native keyboard activation, disabled prerequisite descriptions, focus after the last response, mobile viewport fit, independent transcript and Persian reveals, language and direction attributes, and announced microphone errors. A physical phone and dedicated screen-reader check remain pending.
- **Audio.** Chromium decoded and advanced the three named Piper comparisons and paused the previous sample when another started. It decoded course prompt, replay, and simplification audio; HTTP checks covered all 36 course assets and byte-range service. The browser voice UI displays a common German comparison script, identifies the course default, and distinguishes one expressive style from a different speaker. Independent FFmpeg inspection confirmed the final comparison files were three distinct non-silent mono 24 kHz MP3s. Thorsten played for 5.352 s with a −2.5 dBFS peak, Kerstin for 6.168 s with a −2.4 dBFS peak, and expressive Thorsten for 6.072 s with a −4.3 dBFS peak. The model's tool output did not expose audible input. Acoustic or offline transcription evidence does not settle perceived naturalness. The sponsor's listening acceptance is pending.
- **Privacy and budget.** Chromium fake-source capture and replay worked with no audio request, released both tracks, and left the text box empty for the learner. Requests stayed local. Results stored only scenario and level for a completed checked-text path. No live recognition, external service cost, or public deployment was exercised.
