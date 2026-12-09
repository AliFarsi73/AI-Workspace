# Mock-to-real readiness validation

The independent validator exercised the separately gated conversation path with a local fake provider. The approved offline practice remains a separate regression target. These checks do not activate real inference or measure actual provider quality.

| Case | Expected evidence |
| --- | --- |
| L01 Restrictive startup | With default configuration, capability shows unavailable. No provider request, secret, or learner submission occurs. Blocking the live route leaves the offline guided and written paths usable. |
| L02 Explicit live choice | Capability, separate mode selection, and consent precede a session or microphone upload. Session and turn requests stay same-origin. Switching to offline or leaving the page stops capture and preserves the offline path. |
| L03 Session isolation | Only a valid current session associated with the selected scenario and level may advance. Bad, missing, expired or reused state fails closed before dispatch. One learner's turn history cannot enter another learner's response. |
| L04 Response contract | Valid local fake responses advance only the applicable round. Unrelated or insufficient replies can recover without progress. Malformed or out-of-range provider responses produce safe failure text, no marking of success, no stored invalid response, and no secret or upstream body leakage. |
| L05 Replay and duplicate control | A spent session version cannot cause a second turn or another provider call. A changed payload cannot reuse a spent version. Concurrent actions cannot bypass progression or quota. Auxiliary requests retain their own bounded budgets. |
| L06 Quota and kill switch | Concurrent local fake work reserves budget before provider invocation. Stops and exhaustion block every provider operation. Timeout and provider failure accounting stays conservative. At day/session rollover the state resets only as intended. |
| L07 Safe feedback and translation | Persian appears only on request. Final feedback only follows the relevant dialogue state, and any corrections are capped and quote an actual submitted utterance. Guided and live histories remain distinct. |
| L08 Data minimization | Request traces and storage show no provider credentials, an expected session identifier only, and own-session task data. Audio handling, if enabled, is size-limited and explicitly user initiated. Offline capture and replay never reach the provider. |
| L09 Release boundaries | Test uses loopback with an injected fake provider, including a gate that fails any unexpected network request. No live call, fee or externally served deployment is exercised. |

A test passing with a local process demonstrates behavior in that process. Deployment, multi-instance quota enforcement, paid-service behavior, production audio, human bilingual review, and real-device acceptance require separate evidence and authorization.

## Evidence against the development candidate

Ran `node --test validation/*.test.mjs` from the project directory on local Node and Chromium. **36 checks passed**. That is the 18 existing offline checks, three new browser pilot checks, 13 API/ledger checks, and two prompt contract checks. Browser pilot requests were fulfilled by Playwright routes at the local origin. API tests used the actual Worker and live handler with injected AI and transactional storage fakes. The fetch guard allowed only a fake private Piper response in its dedicated test.

| Area | Observed result |
| --- | --- |
| Gates | Both the Node preview and disabled Worker advertised unavailable live mode. Missing or partial configuration, invalid origin or MIME, missing consent, invalid invite, and failed quota access prevented provider invocation. Guided practice and all earlier offline flows still passed. |
| Browser | Code and affirmative consent preceded the first pilot POST. Input limits matched the backend and the German reply was immediately visible without playback opt-in. The browser posted typed responses and actual Chromium synthetic mic output as a canonical 16 kHz, mono, signed PCM WAV. Stopping capture sent the sample once in the exercised path. Leaving the pilot ended the synthetic media track without an upload. |
| Progress and privacy | A rejected fake answer stayed on the same step, and a second attempt used the rotated token. The incomplete outcome used neutral wording. A submitted audio clip and confirmation text were distinguishable. Guided and live routes left separate outcomes and the live run saved no session, invite, transcripts or responses to local storage, session storage or cookies. |
| Request and response validation | Wrong-channel, unsupported sample-rate, inconsistent-size, and over-duration audio fixtures failed before ASR. A bounded clip produced a fake transcript followed by a fake dialogue result. Malformed provider output and errors returned neither raw diagnostics nor successful progress. Feedback could quote genuinely submitted text and dropped an invented correction. Feedback translations required the updated session token. |
| Replay and accounting | Two simultaneous uses of one turn token produced only one provider invocation. A token could not be reused to change a serialized turn, after expiration, or after tampering. Session envelopes kept prior reply and submitted text unreadable without the server secret. Synthetic same-prefix access attempts shared a pseudonymous counter. Atomic reservations enforced aggregate daily units, failed calls retained reserved units, daily rollover did not reset the 100-start pilot limit, and 35 starts exhausted one UTC date. |
| Speech configuration | Optional private Piper stayed disabled with incomplete configuration. Synthetic private service-token headers and no redirects were used only in the fake transport. Only the current German reply was forwarded for synthesis, and the handler rejected oversized audio. |

During review the engineer aligned visible input lengths with service bounds, made German text visible when a local voice is disabled or absent, and gave incomplete feedback a neutral label. These outcomes were rechecked through the browser suite.

A scripted fake demonstrates accepted and rejected response handling. It cannot establish that a real model scores unrelated or misleading utterances correctly. Actual Cloudflare Durable Object behavior, model retention and provider costs, recognition quality, physical-device recording and playback, and human accessibility testing remain separate release checks. Auxiliary translation and speech requests are rate/budget limited. The browser caches an already translated message within its current session; direct auxiliary requests are not the same replay guarantee as state-changing turns.
