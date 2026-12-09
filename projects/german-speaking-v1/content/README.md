# German–Persian learning content

These original scenarios give learners a short preparation task, a three-turn conversation, and post-conversation feedback. Each scenario is available at A2 and B1. The files are fixtures for the local mock.

| Scenario | A2 outcome | B1 outcome |
| --- | --- | --- |
| [Colleague](colleague.json) | Ask for instructions, check the deadline, and confirm the task. | Clarify priorities, ask how to handle an error, and summarize the plan for both outcomes. |
| [Teacher](teacher.json) | Ask about a child and agree to a short reading routine. | Ask for a concrete example, suggest home practice, and agree when to speak again. |
| [Appointment](appointment.json) | Explain the problem, propose a time, and confirm the day and time. | Explain a more specific problem, negotiate an alternative when a slot is unavailable, and confirm the agreed appointment. |

## Localized content rubric

- **Level and progression.** Give A2 learners concrete prompts and one main action at a time. At B1 keep the everyday register and ask the learner to clarify a constraint, negotiate an option, or summarize a conditional plan. Use the same overall goal categories so progress is easy to understand.
- **Interaction and register.** Use informal `du` with the colleague. Use formal `Sie` with the teacher and the workshop employee. The app can address the learner as `du` throughout. Use ordinary wording that is easy to hear. Preserve the purpose of the original partner turn when simplifying it.
- **Bilingual meaning.** Match intent, register, date, time, quantities, and commitments in each Persian translation. Prefer readable Persian over literal word order. Apply `lang="de"` to German and `lang="fa" dir="rtl"` to Persian. Keep German terms readable when they occur within a Persian grammar explanation.
- **Independent reveals.** Keep translations hidden until requested. Use separate controls to show the German transcript and its Persian translation in the conversation. Offer Persian support for preparation questions, choices, and feedback. Keep the controls in German.
- **Grounded feedback.** Show feedback after the conversation. Offer one concrete positive observation supported by the completed path and up to two corrections. Check each correction's source against a recorded mock transcript or an explicitly selected demonstration utterance. Keep the replacement's intended meaning intact and explain one change in plain German. Persian translations convey the intended meaning even when the German source contains a grammatical mistake. Where no documented correction matches, keep the feedback general and supportive.
- **Mock boundaries.** Fixed partner dialogue and demonstration answers model a possible exchange. Sample errors exist to demonstrate feedback. Label simulated transcription and example-answer input clearly. For unclear or unavailable audio, offer a retry. Pronunciation scoring is outside the approved scope.
- **Privacy.** Refer to fictional situations and use synthetic or explicitly approved audio in validation. Exclude learner names, dates, records, and audio from repository fixtures.

### Suggested German copy

| Context | Copy |
| --- | --- |
| Preparation | Kurz üben |
| Start voice flow | Gespräch starten |
| Voice playback | Anhören |
| Recording | Aufnahme starten / Aufnahme beenden |
| Simplification | Einfacher sagen |
| Independent reveals | Deutschen Text anzeigen / Persische Übersetzung anzeigen |
| Optional demonstration input | Beispielantwort verwenden |
| Recover from inaccessible or unclear audio | Die Aufnahme war nicht deutlich. Versuche es noch einmal. |
| Completion and feedback | Gespräch beenden / Dein Feedback |
| Local mock behavior | In dieser Vorschau sind die Antworten vorgegeben. Deine Aufnahme bleibt im Browser. |

## Data contract

Each file contains one scenario with an `id`, a German `title`, `description`, partner `role`, and `levels` keyed by `A2` and `B1`. Each level has a bilingual `goal`, localized `prep`, ordered `turns`, and `feedback`. A turn contains its partner line and Persian translation, a bilingual `help` variant, and a bilingual demonstration `sample`. Corrections contain exact sample text in `source`, a natural `replacement`, a German `explanation`, and Persian equivalents. The validator owns independent test inputs and expected results.
