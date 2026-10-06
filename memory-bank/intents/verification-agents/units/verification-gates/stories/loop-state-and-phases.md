---
id: loop-state-and-phases
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-loop-control
implemented: true
---

# Story: loop-state-and-phases

## User Story

**As a** orchestrating construction session
**I want** `aidlc-gate init|status|phase|checkpoint|expect|ingest|tally|render|report` wired in `src/bin/aidlc-gate.ts` with a validated phase machine in `state.json`
**So that** the loop is resumable from files and every transition has checked preconditions

## Acceptance Criteria

- [ ] **Given** a planned verified bolt and a clean work tree in scope, **When** `init` runs, **Then** `verification/` and `state.json` (`aidlc-loop-state/v1`, phase `planning`, `base_commit`, config snapshot) are created
- [ ] **Given** phase `planning`, **When** `phase --set implementing` is requested, **Then** it exits 2 (invalid transition per design 4.3)
- [ ] **Given** phase `test-authoring` with a passing red report, **When** `lock` then `checkpoint --name tests --approved-by <name>` run, **Then** phase becomes `implementing` and the approval is recorded with timestamp
- [ ] **Given** a round, **When** `ingest` and `tally` run, **Then** ledger updated through the ledger library and phase moves `verifying -> triaging -> deciding`
- [ ] **Given** any command with `--json`, **When** it completes, **Then** stdout contains an `aidlc-gate-result/v1` object with `next` command hint

## Technical Notes

- Design 4.3, 7.1-7.3; commands from ledger and test-gates libraries are only wired here.

## Dependencies

### Requires
- triage-vote-tally
- review-findings-render
- green-gate-changed-line-coverage

### Enables
- decide-termination
- complete-check-gate
- spec-test-conflict-channel
- phase-write-guard-hook

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `init` on an already initialized bolt | exit 2 unless `--reinit` with phase `aborted` |
| Concurrent commands | serialized by `verification/.lock` |
| Bolt type is not `tdd-verified-construction-bolt` | `init` exits 2 |

## Out of Scope

- Spawning subagents
