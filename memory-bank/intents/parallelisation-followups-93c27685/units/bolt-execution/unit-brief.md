---
unit: bolt-execution
intent: parallelisation-followups-93c27685
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-30T15:00:00.000Z
updated: 2026-10-30T15:00:00.000Z
---

# Unit Brief: bolt-execution

## Purpose

`aidlc-run` start/finish/run state: no code of the bolt worktree executes in the coordinator, admission and integration are exact, effort follows the resolved model.

## Scope

### In Scope
- `finish` isolation and order worker-completes / coordinator-finishes (FR-1)
- start admission lock, finish serialization, run status, named causes (FR-2)
- effort resolution per model (FR-7)

### Out of Scope
- worker guards (`human-interface`)
- question path (`human-interface`)

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-1 | `aidlc-run finish` never executes code of the bolt worktree | Must |
| FR-2 | Run state and integration correctness of `aidlc-run` | Must |
| FR-7 | Effort resolution per model | Should |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| BoltRun | one execution of one bolt | bolt, backend, status (`active`, `finished`, `integrated`), handle |
| StartLock | lock around admission and recording | holder, limit, timestamp |

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 7 |
| Must Have | 5 |
| Should Have | 2 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| finish-no-worktree-code | `aidlc-run finish` never to execute code of the bolt worktree | Must | Planned |
| finish-refused-for-worker | `aidlc-run finish` refused under `AIDLC_ROLE=worker` before any write | Must | Planned |
| worker-completes-record-order | the order "worker completes the record, coordinator finishes" implemen | Must | Planned |
| run-start-admission-lock | admission and recording of a start under one lock | Must | Planned |
| run-finish-integration-state | finishes serialized per topic worktree and the integration outcome rec | Must | Planned |
| run-named-causes | named causes instead of raw errors | Should | Planned |
| effort-per-model | effort support decided from the effort levels of the resolved model | Should | Planned |

## Dependencies

### Depended By
- `human-interface`: events commit and worker profile
- `process-metrics`: run records

## Constraints

- `finish` executes only tools of the topic worktree.
- Every Must requirement works without Orca.
- Every finding id listed in `requirements.md` for the unit ends in `fixed`, `already closed` or `accepted` (settlement rule).

## Success Criteria

- [ ] Planted executables in a bolt worktree never run.
- [ ] Two concurrent starts at the limit admit one.
- [ ] A successful finish writes `integrated`.

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| bolt-execution-finish-isolation-93c27685 | tdd-verified-construction-bolt | finish-no-worktree-code, finish-refused-for-worker, worker-completes-record-order |
| bolt-execution-run-state-93c27685 | tdd-verified-construction-bolt | run-start-admission-lock, run-finish-integration-state, run-named-causes |
| bolt-execution-effort-93c27685 | tdd-verified-construction-bolt | effort-per-model |
