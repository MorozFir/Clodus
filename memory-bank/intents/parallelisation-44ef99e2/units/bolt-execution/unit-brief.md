---
unit: bolt-execution
intent: parallelisation-44ef99e2
phase: inception
status: stories-defined
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-19T18:10:00Z
updated: 2026-10-19T18:10:00Z
---

# Unit Brief: bolt-execution

## Purpose

Run the bolts of an intent concurrently through one runner contract with an Orca backend and a Claude Code subagent
backend, scheduled from the bolt DAG under resource limits, with workers that never block on a local prompt.

## Scope

### In Scope
- Spike: verified capabilities of both backends (subagent resume with context, nested subagents, background subagent
  in its own worktree, permission settings of subagents and Orca workers, Orca `ask`/`reply` and wake of an idle
  worker, `check --wait`, Orca binary resolution, environment visible to hooks in each backend)
- `aidlc-run` CLI (`integrations/specsmd/src/run/`): command tree for the whole unit and for `human-interface`
  (`plan`, `next`, `start`, `state`, `finish`, `cleanup`; `ask`, `inbox`, `answer` registered as stubs for
  `human-interface-questions`)
- Runner contract: brief, backend, model/effort from `aidlc-models`, worktree, permission profile, env marker
  `AIDLC_ROLE=worker`, run record
- Backend selection (intent setting -> project setting -> orca when probe ok -> subagent; `session` explicit) with the
  rule that selected it; decision table FR-3
- Reconciliation of `aidlc-models delegate` (stage level) with the runner (one documented model, no unused path)
- Orca binary resolution (`ORCA_CLI_COMMAND`, `orca-ide`, bare `orca` only inside Orca terminals)
- `memory-bank/execution.yaml` (backend preference, `max_parallel_bolts: 5`, verifiers per bolt, refuters, memory
  threshold, test concurrency)
- DAG from `requires_bolts`/`enables_bolts`, `owned_paths` overlap refusal, ready set under limits, resumable loop
  state, cleanup of workers, worktrees and branches

### Out of Scope
- Question routing and autonomy (`human-interface`), branch model (`git-model`), skills text (`methodology-docs`)
- Codex role forms

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-2 | Execution backends for a bolt | Must |
| FR-3 | Decision rules: orchestration vs subagents | Must |
| FR-4 | Coordinator loop over a bolt DAG | Must |
| FR-5 | Resource limits | Should |
| FR-7 | Non-interactive workers (permissions) | Must |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| BoltRun | one execution of one bolt | bolt, backend, rule, model, effort, worktree, branch, status, started, ended |
| Backend | executor kind | `orca`, `subagent`, `session` |
| PermissionProfile | allowed tools, paths, commands of a worker | per bolt type and stage |
| LoopState | coordinator state of an intent | runs, ready, blocked, waves, limits snapshot |
| ExecutionConfig | `memory-bank/execution.yaml` | backend, max_parallel_bolts, limits |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| `aidlc-run plan --intent` | DAG, waves, overlaps | intent | plan JSON |
| `aidlc-run next --intent` | bolts to start now | loop state, limits | list + reasons for blocked |
| `aidlc-run start <bolt>` | launch on selected backend | bolt, `--backend` | BoltRun, launch argv / spawn spec |
| `aidlc-run state` / `finish <bolt>` / `cleanup` | loop state, completion, leftovers | intent | state, removed items |

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 12 |
| Must Have | 10 |
| Should Have | 2 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| subagent-backend-capabilities | Verified capabilities of the subagent backend | Must | Planned |
| orca-backend-capabilities | Verified capabilities of the Orca backend | Must | Planned |
| backend-decision-rules | Decision table orchestration vs subagents | Must | Planned |
| bolt-runner-contract | Bolt runner contract and `aidlc-run start` | Must | Planned |
| backend-selection | Backend selection with recorded rule | Must | Planned |
| orca-binary-resolution | Orca binary resolution | Must | Planned |
| worker-permission-profile | Worker permission profile and escalation | Must | Planned |
| stage-delegation-reconcile | Stage delegation reconciled with the runner | Should | Planned |
| bolt-dag-plan | Bolt DAG plan and ready set | Must | Planned |
| owned-paths-overlap | Owned paths overlap refusal | Must | Planned |
| execution-limits | Concurrency and resource limits | Should | Planned |
| loop-state-resume | Resumable loop state and cleanup | Must | Planned |

## Dependencies

### Depended By
| Unit | Reason |
|------|--------|
| human-interface | runner contract, worker env marker, `aidlc-run` command tree |
| methodology-docs | coordinator loop skill |

### External Dependencies
| System | Purpose | Risk |
|--------|---------|------|
| Orca runtime | worker backend | Medium |
| Claude Code Agent tool | subagent backend | Medium |

## Constraints

- Every Must requirement works without Orca.
- The subagent backend is Claude Code only; a subagent backend run ends when the coordinator session ends (resume from
  loop state).
- `owned_paths` of concurrent bolts never overlap.
- The tool decides deterministically; the coordinator session performs spawns that only it can perform (Agent tool)
  from a spawn spec printed by `aidlc-run start`.

## Success Criteria

- [ ] Same plan completes on `orca` and on `subagent`
- [ ] DAG "two independent + one dependent" runs as two concurrent then one
- [ ] No permission prompt in workers; out-of-profile action -> escalation
- [ ] No leftovers after the loop; resume after coordinator restart

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| bolt-execution-spike-44ef99e2 | spike-bolt | subagent-backend-capabilities, orca-backend-capabilities, backend-decision-rules |
| bolt-execution-runner-44ef99e2 | tdd-verified-construction-bolt | bolt-runner-contract, backend-selection, orca-binary-resolution, worker-permission-profile, stage-delegation-reconcile |
| bolt-execution-scheduler-44ef99e2 | tdd-verified-construction-bolt | bolt-dag-plan, owned-paths-overlap, execution-limits, loop-state-resume |
