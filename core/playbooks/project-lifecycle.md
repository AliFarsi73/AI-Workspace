# Project lifecycle

Follow [AGENTS.md](../../AGENTS.md) and the [operational checkpoints](../hooks/README.md) throughout.

1. **Form the team.** Draft a [project brief](../templates/project-brief.md) with the human. Agree on objectives, acceptance criteria, project paths, roles, and access. Create the project folder and `memory.md`, and record approval before delegating execution.
2. **Design.** The lead spawns the Architect using the host's native controls and sends a scoped [assignment](../templates/agent-assignment.md). The Architect proposes the design and validation checks. The lead records the agreed approach and requests human approval for any scope or permission change.
3. **Build.** The lead spawns the Builder with the approved paths and local checks. The Builder implements on a topic branch and reports the diff, check results, and remaining issues.
4. **Review.** The lead spawns the Reviewer independently, with the brief, acceptance criteria, and implementation diff. The Reviewer inspects the work, runs permitted non-mutating checks, and reports findings with evidence and any validation limits. The lead routes fixes to the Builder and sends them back to the Reviewer for verification.
5. **Hand off.** The lead presents the branch, diff, review results, and any open issues to the human for acceptance. Any push, publication, deployment, or merge requires explicit approval for that action.
6. **Close.** Record the acceptance and closeout decisions. With human approval, move the project folder to `archive/<slug>/` and close its native subagent sessions. Keep generic resources in `core/` and retain project memory with the archived project.
