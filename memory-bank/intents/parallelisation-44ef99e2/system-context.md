---
intent: parallelisation-44ef99e2
phase: inception
status: context-defined
updated: 2026-10-19T18:10:00Z
---

# parallelisation-44ef99e2 - System Context

The intent changes the AI-DLC toolkit itself (`integrations/specsmd`, `.specsmd/aidlc`, `.claude/`, CLAUDE.md, docs).
The system under change is the **coordinator toolchain**: the deterministic CLIs (`aidlc-git`, `aidlc-gate`,
`aidlc-models`, `aidlc-hook`, new `aidlc-run`, new `aidlc-metrics`) and the skills that drive them from the
coordinator session.

## Actors

- **Developer** (human): starts an intent in a terminal on their branch, answers questions, chooses the autonomy
  level and the target branch, pushes and opens MR/PR.
- **Coordinator session** (Claude Code session in the developer's terminal): runs inception, the coordinator loop of
  construction, integrations; the only party that talks to the developer.
- **Bolt worker, Orca backend** (Orca worker in a bolt worktree, Claude Code or another Orca client): executes one bolt;
  sends questions and escalations to the coordinator.
- **Bolt worker, subagent backend** (Claude Code background subagent, own worktree): executes one bolt or one stage;
  returns results or a `needs-decision` result to the coordinator.
- **Verification roles** (`aidlc-*` subagents): run inside the verify stage of a tdd-verified bolt.
- **Hooks** (`aidlc-hook` pre-tool-use, SubagentStop, git hooks): guard human-only decisions, branch names, commit rules.

## External Systems

- **Git** (local repository, remote `origin`): branches, worktrees, merge commits; push is human-only.
- **Orca runtime** (optional, `orca` / `orca-ide` CLI): worktree provider, worker start/stop, `ask`/`reply`,
  `check --wait`, terminal control. Risk: medium (binary resolution, asynchronous removal, stale coordinator handle).
- **Claude Code runtime** (required for the subagent backend): Agent tool (background, worktree isolation), resume of
  a subagent with its context, notifications, hooks input (`agentId`). Risk: medium (capabilities to verify by spike).
- **GitHub CLI** (`gh`, human-only): MR/PR creation, unchanged.

## Data Flows

### Inbound

- Developer answers and decisions -> coordinator -> decision records (`aidlc-gate`, inception/construction logs) with
  `decided-by` and autonomy level.
- Worker events (done, question, escalation, failure) -> coordinator inbox (event log under `memory-bank/`), from Orca
  orchestration messages or subagent results.
- Git history and memory-bank frontmatter -> `aidlc-metrics`.

### Outbound

- Bolt runs: worker launch (backend, model, permission profile, worktree, brief) from `aidlc-run`.
- Answers to workers: Orca `reply` plus wake, or resume of the subagent with the answer.
- Integrations: one `--no-ff` merge commit per isolated bolt into the topic branch (trailer `Bolt: <bolt-id>`).
- MR/PR text for the configurable target branch (human publishes).
- Metrics reports (baseline, final) in the intent directory.

## Context Diagram

```mermaid
C4Context
    title System Context - parallelisation-44ef99e2

    Person(dev, "Developer", "Terminal on the topic branch")
    System(coord, "Coordinator session + toolchain", "aidlc-run, aidlc-git, aidlc-gate, aidlc-models, aidlc-metrics, hooks")
    System_Ext(orca, "Orca runtime", "Optional worker backend and worktree provider")
    System_Ext(cc, "Claude Code subagents", "Subagent backend, verification roles")
    System_Ext(git, "Git repository", "Topic branch, bolt branches, target branch")

    Rel(dev, coord, "Answers questions, sets autonomy and target")
    Rel(coord, orca, "worker start, reply, wait for events")
    Rel(orca, coord, "ask, escalation, worker_done")
    Rel(coord, cc, "spawn, resume with answer")
    Rel(cc, coord, "result or needs-decision")
    Rel(coord, git, "bolt branches, merges, status")
```

## Boundaries

- In: AI-DLC toolkit code, skills, agents, bolt types, project rules, docs, memory-bank schema of `git:` blocks.
- Out: Orca itself, Claude Code itself, Codex role forms, remote CI, push/MR automation.
