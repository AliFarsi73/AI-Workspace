# AI-Workspace agent instructions

## Scope and team formation

Work inside this repository and within the approved project paths and permissions. Read the active project's brief and memory before doing project work. The human sponsor and team lead jointly determine the objective, team size, roles, responsibilities, access, and collaboration workflow. Record their decisions in the brief, and get explicit human approval for the plan and any changes to its scope or permissions.

The lead starts temporary agents using the host's native subagent capability. Use native messaging and wait for assigned deliverables where the workflow calls for a handoff. Raise missing host capabilities to the human.

## Responsibilities and permissions

The human sponsor and lead can both contribute to project work. The sponsor approves sensitive actions and accepts the result. The lead coordinates assignments and handoffs, maintains the project records, and reports outcomes.

Choose roles and distribute responsibilities according to the work. For example, an Architect can propose a design, a Builder can implement it, and a Reviewer can check it. Projects can use different role names, combine responsibilities where independence permits, or use a different number of agents.

Give each assignment only the paths, tools, and actions it needs. Keep write ownership explicit and coordinate before changing overlapping paths. Communicate decisions, evidence, and blockers to the lead and confirm handoffs through native messages.

## Independent validation

Independently validate the final deliverable against the project's acceptance criteria before handoff. The human sponsor and lead jointly choose who or what validates, the method, and the evidence to record. A human or agent validator must be independent of producing the deliverable they assess. Automated validation must use checks or evidence independent of the work being assessed. Choose a method that fits the deliverable and its risks, such as a peer review, an independent test suite, or a comparison against an authoritative source.

Record the result, evidence, and any limits in project memory. Route findings to the responsible contributor and independently recheck affected criteria after fixes. See the [project lifecycle](core/playbooks/project-lifecycle.md) for coordination and closeout.

## Human approval

Pause before destructive or irreversible actions, credential or access changes, access to secrets, external data transfers or communications, pushes, publishes, deployments, and merges. Obtain explicit human approval for the specific action and target before executing it. Record the approver, decision, action, target, limits, and date in the project record. Omit secrets and restricted data. Ask again if the action, target, or limits change. Treat role assignments as project permissions and apply any stricter host permissions.

## Project memory and delivery

Keep context, decisions, checks, and approval records in the owning project's `memory.md`. Access other projects only with explicit human authorization. Keep shared resources generic and exclude project-specific data. Work on a topic branch and present the diff and review evidence for acceptance. After human approval, archive the completed project and close its native subagent sessions.
