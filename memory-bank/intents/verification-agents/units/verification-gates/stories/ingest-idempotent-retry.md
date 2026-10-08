---
id: ingest-idempotent-retry
unit: verification-gates
intent: verification-agents
status: complete
priority: should
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: ingest-idempotent-retry

## User Story

**As a** bolt owner
**I want** `aidlc-gate ingest` to complete when the ledger already holds the round with identical reports
**So that** a crash between the ledger write and the state write does not leave the loop without a way forward

## Acceptance Criteria

- [ ] **Given** the ledger holds round 1 and the state is still `verifying` round 1, with the same role reports on disk, **When** `aidlc-gate ingest --round 1` runs, **Then** it succeeds, the phase becomes `triaging` and the ledger is not changed
- [ ] **Given** the state write fails once after the ledger write, **When** `ingest --round 1` is retried, **Then** the retry succeeds
- [ ] **Given** the ledger holds round 1 but the reports on disk list other roles or findings that are not in the ledger, **When** `ingest --round 1` runs, **Then** it fails and names the difference

## Technical Notes

- Origin: final review of the intent, round 1, finding F10 f-78782123b634. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| round N+1 requested while the ledger holds round N | normal ingest |
| round N-1 requested | existing round-order error |
| failed roles recorded in the ledger round | must match the current `failed` marks |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
