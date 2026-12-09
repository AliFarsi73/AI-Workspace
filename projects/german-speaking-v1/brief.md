# German Speaking Practice for Persian Speakers — Version 1

## Objective

Help Persian speakers who have studied German at A2–B1 and lack speaking confidence practice completing everyday conversations in German. The intended outcome is greater confidence at work, at school, and in everyday transactions.

- Human sponsor: project requester. Team lead: the coordinating assistant.
- Deliverable: a browser-based learning app that a learner can use without an account.
- Status: Version 1 requirements and local mock implementation plan approved. Live provider use remains subject to separate approval.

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

A learner can start immediately, complete a spoken task in each of the three scenarios, hear German replies, reveal a Persian translation when needed, and receive feedback grounded in their own sentences after the conversation. The [execution plan](execution-plan.md#acceptance-and-independent-validation) specifies proposed checks and evidence for this outcome.

## Team and workflow

The sponsor approved three temporary native subagents for app delivery, learning design, and independent validation, with scoped permissions and direct handoffs. See the [execution plan](execution-plan.md#proposed-team-and-permissions) for the roles and [project memory](memory.md#execution-log) for the actual assignments.

## Project records

- Topic branch: `german-speaking-v1-plan`, based on `origin/main`.
- Project decisions, approval records, and eventual validation evidence: [project memory](memory.md).
