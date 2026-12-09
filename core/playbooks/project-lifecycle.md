# Project lifecycle

Follow [AGENTS.md](../../AGENTS.md) and the [operational checkpoints](../hooks/README.md) throughout.

1. **Agree on the plan.** The human sponsor and lead jointly draft the [project brief](../templates/project-brief.md). Choose the team size, roles, responsibilities, access, and workflow. Set the acceptance criteria and agree on an independent validation method, who or what will perform it, and the evidence to collect. Create the project folder and `memory.md`, and record human approval before delegating.
2. **Coordinate the work.** Start agents as needed using the host's native controls and give them scoped [assignments](../templates/agent-assignment.md). Use the workflow in the brief to sequence or parallelize work and coordinate handoffs. Work on a topic branch and record decisions, changes, and blockers. Get human approval for scope or permission changes.
3. **Validate the final deliverable.** Apply the agreed independent method to the final result against the acceptance criteria. Record findings, supporting evidence, and any limits. Route fixes to the responsible contributor and independently recheck affected criteria.
4. **Hand off.** Present the deliverable, branch and diff where applicable, validation evidence, and open issues to the human for acceptance. Any push, publication, deployment, or merge requires explicit approval for that action.
5. **Close.** Record the acceptance and closeout decisions. With human approval, move the project folder to `archive/<slug>/` and close its native subagent sessions. Keep generic resources in `core/` and retain project memory with the archived project.
