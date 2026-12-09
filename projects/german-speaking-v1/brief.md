# German Speaking Practice for Persian Speakers — Version 1

## Objective

Help Persian speakers who have studied German at A2–B1 and lack speaking confidence practice completing everyday conversations in German. The intended outcome is greater confidence at work, at school, and in everyday transactions.

- Human sponsor: project requester. Team lead: the coordinating assistant.
- Deliverable: a browser-based learning app that a learner can use without an account.
- Status: the human sponsor accepted the revised offline preview as the foundation for the gated live implementation. Live activation remains a separate decision.

## Approved requirements

1. Give learners a short interactive preparation exercise, followed by a multi-turn AI voice conversation. Learners listen to the AI and speak their replies. The AI can repeat or simplify its response when asked. Adapt vocabulary and question complexity to A2 or B1.
2. Provide three scenarios:
   - **Speak with a colleague:** ask for instructions and confirm what was understood.
   - **Speak with a child's teacher:** ask about the child's situation and agree on a next step.
   - **Make an appointment by phone:** explain the reason, propose a time, and confirm the day and time. Simulate the call inside the app.
3. Use simple German for menus, instructions, exercises, conversation, and feedback. Let the learner reveal an AI reply's German text and Persian translation separately. Keep Persian translations hidden by default and make them available on demand for sentences in exercises and feedback too.
4. Give feedback after the conversation ends, in simple German. Include one positive observation and at most two meaningful corrections in grammar, word choice, or phrasing. Ground each correction in a sentence the learner actually said and give a more natural example. If audio is unclear, ask the learner to repeat it.
5. Offer immediate use without registration. The working proposal is to keep only completion markers on the current browser. Pronunciation scoring is deferred.

## Acceptance criteria

The first mock failed human acceptance on language-learning quality. The revised mock was subsequently accepted as a foundation. These remain regression criteria:

- **Audio:** All partner prompts and simplified variants play natural-sounding German from an auditable neural source with no paid or live calls. Three German voice samples use the same script and comparable rendering conditions. They are labeled, playable, and accessible without starting a lesson or granting microphone permission. Verify decoding and playback separately from human judgments of prosody, clarity, and listening effort.
- **Correction and recovery:** A wrong preparation choice gets a specific explanation, the correct German example, and an optional Persian translation. The learner can retry and knows what to do next. Unavailable controls have a visible explanation tied to the relevant step.
- **Conversational continuity:** Each turn has a clear purpose, a believable response to the preceding turn, and a useful retry for an off-topic or unsupported answer. Repetition and simplification preserve progress. The two difficulty levels and the formality of each situation are observable.
- **Honest outcomes:** Scripted examples and unsupported free-form attempts are represented explicitly. Blank, meaningless, unrelated, or unresolved answers neither advance the task as correct nor earn completion credit. Demonstration progress stays distinct from a learner completing the authored checks. The user can distinguish the preview's deterministic behavior from future AI recognition and language assessment.
- **Product-quality review:** Independently walk through the entire learner journey, including mistakes, keyboard navigation, Persian reveals, microphone denial, feedback, and returning to another scenario. Record findings across usability, accessibility, education, conversational realism and audio. Assign fixes and retest before inviting the human to accept the revision. Keep native-device, screen-reader, and fluent listener evidence distinct from browser automation.

See the [execution plan](execution-plan.md#acceptance-and-independent-validation) for the initial checks and [the quality review](validation/README.md) for updated evidence.

The live phase adds German speech recognition, context-aware A2/B1 responses, recognition of valid paraphrases, grounded corrections of actual learner sentences, optional Persian translation, and dynamic German audio. The live path must pass local tests with an inert default, request limits, authenticated ephemeral sessions, no media retention, and an aggregate quota before an activation request. After separate approval, a private, synthetic trial must independently evaluate actual AI and voice quality and validate the Free account cutoff. See the [pilot handoff](app/live-pilot.md).

## Team and workflow

The sponsor approved three temporary native subagents for app delivery, learning design, and independent validation, with scoped permissions and direct handoffs. See the [execution plan](execution-plan.md#proposed-team-and-permissions) for the roles and [project memory](memory.md#execution-log) for the actual assignments.

## Project records

- Topic branch: `german-speaking-v1-plan`, based on `origin/main`.
- Project decisions, approval records, and eventual validation evidence: [project memory](memory.md).
