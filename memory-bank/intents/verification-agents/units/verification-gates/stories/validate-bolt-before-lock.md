---
id: validate-bolt-before-lock
unit: verification-gates
intent: verification-agents
status: complete
priority: should
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: validate-bolt-before-lock

## User Story

**As a** bolt owner
**I want** `aidlc-gate` to check that `memory-bank/bolts/<bolt>/bolt.md` exists before creating the verification directory or taking the lock
**So that** a mistyped `--bolt` leaves no directory behind

## Acceptance Criteria

- [ ] **Given** a mistyped `--bolt typo`, **When** any locking `aidlc-gate` command runs, **Then** a usage error names the missing `bolt.md` and `memory-bank/bolts/typo/` is not created
- [ ] **Given** an existing bolt, **When** a command runs, **Then** behavior is unchanged

## Technical Notes

- Origin: final review of the intent, round 1, finding f-7a25a4998c85. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `init` for an existing bolt without `verification/` | the directory is created by `init` as before |
| read-only commands (`status`) on a missing bolt | the same usage error |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
