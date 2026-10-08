---
id: ledger-state-machine
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-ledger
implemented: true
---

# Story: ledger-state-machine

## User Story

**As a** bolt owner
**I want** a forward-only findings ledger `verification/findings.json` with statuses `OPEN -> FIXED | REFUTED | ACCEPTED`
**So that** no finding silently disappears or reopens, matching upstream `main-v2` review-findings semantics

## Acceptance Criteria

- [ ] **Given** a terminal finding (FIXED, REFUTED, ACCEPTED), **When** any transition is attempted, **Then** it is rejected; property test over random event sequences finds no exit from a terminal status
- [ ] **Given** an OPEN finding with linked repro tests passing in the last green report and absent in the next round of its reporters, **When** the ledger is updated, **Then** the status becomes FIXED with `resolution.by: gate`
- [ ] **Given** a FIXED fingerprint reported again, **When** the ledger ingests it, **Then** a new OPEN record with `regression_of` and id suffix `-r<round>` is created and an `oscillation` flag is raised
- [ ] **Given** a REFUTED fingerprint reported again, **When** the ledger ingests it, **Then** it is added to `suppressed` with reason `refuted-earlier`
- [ ] **Given** an OPEN finding, **When** a human acceptance is applied with kind `accepted` or `deferred`, rationale and approver, **Then** the status becomes ACCEPTED with `resolution` filled; without rationale it is rejected
- [ ] **Given** load-bearing evaluation, **When** a confirmed finding has severity high and confidence 0.7, **Then** `load_bearing` is true; `predates` or `origin: predates_change` findings are never load-bearing

## Technical Notes

- Design 8.3-8.4; every mutation appends to `history`; severity can only be lowered (`severity_reported` kept).
- Library API: `applyReports`, `applyVerdicts`, `markFixed`, `accept`, `loadBearingSet`.

## Dependencies

### Requires
- fingerprint-and-dedup

### Enables
- triage-vote-tally
- decide-termination
- review-findings-render

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Accepting a critical finding | requires an explicit `force_critical` flag (CLI `--force-critical`) |
| `not-reproduced` repro | load_bearing false, advisory true, still OPEN |
| Ledger file corrupted | typed error, exit 1, no overwrite |
| Two rounds ingested out of order | rejected (round must be last + 1) |

## Out of Scope

- Human UI for dispositions
