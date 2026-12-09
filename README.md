# AI-Workspace

A personal workspace for temporary AI teams. The human approves the project objective, team, and permissions. A lead coordinates native subagents to design, implement, and independently review the work.

| Path | Purpose |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Workspace rules, responsibilities, and approval protocol |
| [core/tools/](core/tools/README.md) | Reusable tools |
| [core/skills/](core/skills/README.md) | Reusable skills |
| [core/hooks/](core/hooks/README.md) | Operational safeguards |
| [core/playbooks/](core/playbooks/README.md) | Reusable workflows |
| [core/templates/](core/templates/README.md) | Copyable project and assignment templates |
| [projects/](projects/README.md) | Active projects and their temporary teams |
| [archive/](archive/README.md) | Completed projects and their records |

## Start a project

1. Copy the [project brief](core/templates/project-brief.md) into `projects/<slug>/brief.md` and create `projects/<slug>/memory.md` for the project's decisions, approvals, and evidence.
2. Agree on the objective, team, permissions, and acceptance criteria with the human sponsor.
3. Use the [project lifecycle](core/playbooks/project-lifecycle.md) and the [agent assignment](core/templates/agent-assignment.md) to coordinate the team and prepare the work for review.

The workspace uses Markdown and Git. Run the workflow through your host's native subagent controls.
