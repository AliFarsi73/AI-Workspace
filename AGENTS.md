# AI-Workspace agent instructions

## Scope and team formation

Work inside this repository and within the project paths and permissions assigned by the human. Read the active project's brief and memory before doing project work. Ask the human to approve the objective, team membership, roles, access, and any changes to that scope. The human can also perform project work.

The lead forms a temporary team with the host's native subagent capability. Use native messaging and wait for each assigned deliverable. Raise missing host capabilities to the human. Review the [project lifecycle](core/playbooks/project-lifecycle.md) for handoffs and closeout.

## Responsibilities and permissions

These are roles for a project. Record the people or native agent sessions assigned to them in the project brief.

| Role | Responsibility | Allowed actions within approved scope |
| --- | --- | --- |
| Human sponsor | Sets direction, approves the team and sensitive actions, accepts the result | Approves or denies specific requests |
| Lead | Coordinates assignments and handoffs, resolves conflicts, presents results | Reads approved context, maintains the approved project records, assigns work within approved permissions |
| Architect | Designs the structure and approach | Reads approved context, proposes decisions and acceptance checks |
| Builder | Implements the approved approach | Edits assigned paths and runs approved local checks |
| Reviewer | Independently validates the implementation against acceptance criteria | Reads approved context, inspects the diff, runs allowed non-mutating checks and reports findings |

Give each assignment only the paths, tools, and actions it needs. Keep write ownership explicit and coordinate before changing overlapping paths. Communicate decisions, evidence, and blockers to the lead and confirm handoffs through native messages. The Builder handles review fixes and the Reviewer verifies them.

## Human approval

Pause before destructive or irreversible actions, credential or access changes, access to secrets, external data transfers or communications, pushes, publishes, deployments, and merges. Obtain explicit human approval for the specific action and target before executing it. Record the approver, decision, action, target, limits, and date in the project record. Omit secrets and restricted data. Ask again if the action, target, or limits change. Treat role assignments as project permissions and apply any stricter host permissions.

## Project memory and delivery

Keep context, decisions, checks, and approval records in the owning project's `memory.md`. Access other projects only with explicit human authorization. Keep shared resources generic and exclude project-specific data. Work on a topic branch and present the diff and review evidence for acceptance. After human approval, archive the completed project and close its native subagent sessions.
