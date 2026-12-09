# Project memory

## Decisions and approvals

| Date | Decision maker | Decision and scope |
| --- | --- | --- |
| 2026-12-09 | Human sponsor | Approved Version 1 requirements in conversation, including A2–B1, the three scenarios, voice input and output, simple German menus and post-conversation feedback, optional Persian sentence translations, and no accounts. Pronunciation scoring is deferred. |
| 2026-12-09 | Human sponsor | Authorized writing the brief, initializing project memory, and proposing the team and execution plan for approval. |

| 2026-12-09 | Human sponsor | Approved the temporary team, scoped permissions, reuse strategy, architecture and workflow, with a $0 budget. Authorized local mock implementation and private Cloud preview, commit/push to the project branch and a draft PR. Live AI, public deployment, purchases and merging are outside this approval. |
| 2026-12-09 | Human sponsor | Rejected the first technical mock in the human acceptance test. Authorized a product-quality revision with the existing team, new neural voice samples, better educational recovery and outcome checks, and updates to the existing draft PR. The cost ceiling remains $0. Paid services and public deployment require separate approval. |
| 2026-12-09 | Human sponsor | Accepted the revised mock as the foundation. Authorized the gated live implementation, tests with local substitutes, and a push to draft PR #2. The budget remains $0. Live service activation, public deployment, and any spending require separate approval. |

## Planning evidence

- The planning branch is based on GitHub `main` at `4d9dfa6`. The workspace rules, project templates, and lifecycle were consulted.
- [Execution plan](execution-plan.md) contains the lead's proposals. The sponsor approved the planning baseline. The implementation uses local mocks under the $0 authorization.
- During initial planning, direct pricing pages returned HTTP 403. The reuse review verified Workers, Durable Objects, and Workers AI rates from Cloudflare’s official GitHub documentation. The updated plan documents a future free-tier pilot design, with live services outside the current approval. Direct OpenAI and Deepgram rates remain unverified.
- Local completion markers are a working proposal. The provider's processing region and retention terms, supported browser matrix, and any hosted speech fallback are planning decisions or validation gates, as specified in the plan.

## Validation and handoff

Independent fixture design starts in parallel with the implementation. Validation of the integrated mock follows the first scenario and then the full candidate. Record the candidate revision, independent validator, criteria covered, findings, evidence locations, limitations, and recheck results here. Keep learner recordings, transcripts, and credentials out of project memory.

## Execution log

| Milestone | Status and evidence |
| --- | --- |
| Approval and team kickoff | Approved by the sponsor on 2026-12-09. Three native sessions started with scoped ownership. |
| Content contract and fixtures | Designer sent the colleague fixture first, followed by teacher and appointment fixtures, directly to the engineer and validator. Validator prepared criteria independently before inspecting implementation. |
| First scenario | Colleague A2/B1 fixture audit passed. Before enabling the other scenarios, the lead verified colleague A2 in Chromium from preparation through three replies and grounded feedback, with a successful local MP3 response. |
| All scenarios and independent review | Complete for the mock candidate. The engineer enabled all six scenario-level variants. The independent validator passed 16 tests, and contributor checks passed four service tests and six Chromium flows. |
| Private preview and draft PR | Sprechraum opened and verified in private shared Cloud Chrome. The project branch was pushed and [draft PR #2](https://github.com/AliFarsi73/AI-Workspace/pull/2) opened against main. |

| Native agent ID | Role, permissions, and initial handoff |
| --- | --- |
| `/root/web_speech_engineer` | Owns writes to `app/`, with Node, local browser tools, and synthetic provider fixtures. Agrees on the content contract with the designer and hands mock entry points to the validator. |
| `/root/learning_designer` | Owns writes to `content/`, with local text and JSON tools. Delivers original German/Persian exercises, dialogues, and feedback cues, beginning with the colleague scenario at both levels. |
| `/root/product_validator` | Owns writes to `validation/` and reads the integrated app/content. Uses local browser automation and synthetic inputs. Develops independent criteria and sends findings directly to responsible agents. |

The lead edits project records and shared reuse guidance and owns the authorized GitHub delivery and private Cloud preview. For predictable playback, the lead synthesized 36 fixed German prompt and simplification fixtures using verified Debian eSpeak NG packages extracted into a temporary directory, then encoded them with the existing ffmpeg. No runtime package or paid service is required. Agents use native messages for direct handoffs. Their scopes constrain project assignments under the existing host sandbox.

### Validation evidence

The validator independently derived cases from the brief, tested the colleague-only candidate, then ran the final Chromium and Node suite on the implementation recorded in commit `31144ca`. Evidence and commands are in [independent validation](validation/README.md). The validation and authoring agents communicated directly about content wording, feedback grounding, focus and spoken playback. The engineer corrected specific praise that could appear after unrelated manual replies. The designer revised three German/Persian formulations. The validator rechecked the fixes and found no remaining mock-candidate findings.

Validation covered all six scenario-level flows, separate German and Persian reveals, synthetic-media microphone capture and recovery, all 36 local MP3 assets, feedback grounding, keyboard focus, a mobile-emulated layout, local completion storage, and local-only traffic. Live recognition, actual mobile devices, a dedicated screen reader, and fluent human bilingual review remain outside this test evidence. A public deployment and a live service quota require separate authorization.


## Human acceptance rework

The three previously assigned native agents were reactivated. The designer owns learning content, the engineer owns app behavior, and the validator starts from an independent review of the rejected experience. The lead also owns neural audio generation, voice sample provenance, the acceptance criteria, project records and GitHub delivery. The earlier automated success is evidence of functional behavior only. Human acceptance is pending the quality rework and new independent review.

| Step | Evidence / status |
| --- | --- |
| Learner walkthrough and requirement reconciliation | Independent baseline walkthrough reproduced false success, generic feedback, unexplained controls, and unclear demo behavior. Acceptance criteria revised. |
| Content and interaction | Revised all six lesson variants with plausible replies, targeted explanations, translated models and reaction text. Bounded local matching can reject valid unlisted paraphrases. Guided selections and examples do not earn own-answer history credit. |
| Neural audio and comparison | Replaced 36 course clips with local neural Piper synthesis and published three comparable playback profiles using two speakers, all at $0. Source, license notes, and technical comparison are in [voice research](app/voice/README.md). |
| Independent product-quality evaluation and rechecks | The reactivated validator completed a learner walkthrough and passed 18 checks on the final revision. Contributor tests passed 4 service checks and 6 Chromium flows. The lead ran axe-core 4.14.1 at 390 px and found no violations in the five scanned views. Perceptual listening, real phone and screen-reader testing, and human bilingual acceptance remain open. |


The designer and engineer handed off the revised content and app before both sessions hit the usage limit. The lead completed audio, documentation, and contributor test updates. The independent validator resumed after the limit and completed the final learner review. The revised candidate stays on [draft PR #2](https://github.com/AliFarsi73/AI-Workspace/pull/2). No paid or live service was used.


## Mock-to-real phase

The same native team was reactivated. `/root/web_speech_engineer` implemented the browser consent, voice capture, text dialogue, translations, and dynamic playback. `/root/learning_designer` supplied the German level-aware dialogue and feedback prompts and the Persian translation prompt. `/root/product_validator` independently exercised the provider and browser boundaries with local doubles. The lead implemented the Worker, canonical audio checks, encrypted sessions, quota ledger, optional private Piper adapter, and activation handoff.

The provider path prefers the existing Workers AI binding with Whisper large-v3-turbo and Qwen3 30B A3B FP8. Browser-local German speech is optional. For consistent neural speech on a device with no adequate local voice, an existing approved CPU host can run Piper privately. The default Worker switch is off, and the Node server remains offline-only. No external runtime activation, public deployment, or spending occurred.

The independent suite passed 36 checks and the combined suite passed 40, including cancellation during recording with no upload, strict WAV validation, encrypted-token tamper and replay protection, concurrent quota reservations, fake Piper transport, on-demand Persian, and offline regression. The lead also exercised the allowlisted Worker assets and Python bridge with local fakes. The team corrected silent-mode prompt visibility, incomplete feedback wording and text-limit drift during review.

The [pilot handoff](app/live-pilot.md) lists the exact account, credential, privacy and approval gates. The [independent readiness review](validation/live-prep.md) records local evidence. Real model quality, multi-device recording/playback, provider limits on the nominated Free account, and the private ingress remain unverified until separately authorized.
