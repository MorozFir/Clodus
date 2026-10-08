---
id: calibration-results-docs
unit: verifier-agents
intent: verification-agents
status: complete
priority: should
created: 2026-10-08T15:33:48.000Z
assigned_bolt: verifier-agents-tuning
implemented: true
---

# Story: calibration-results-docs

## User Story

**As a** reader of the roles reference
**I want** the calibration section to show the measured results and link the reports
**So that** the readiness of each role is visible without opening the memory bank

## Acceptance Criteria

- [ ] **AC-1**: **Given** `docs/en/verification/roles.md` and `docs/ru/verification/roles.md`, **When** the calibration section is read, **Then** it no longer says `pending` and gives per role the recall and precision on clean controls of run 1 and run 2 with links to both reports
- [ ] **AC-2**: **Given** both languages, **When** they are compared, **Then** the section has identical content (same numbers, links and structure), neutral wording without agent or model words
- [ ] **AC-3**: **Given** the documentation checks of `verification-docs-loop`, **When** they run, **Then** the calibration test asserts both report links and the result values instead of `pending`, and every other documentation check still passes

## Technical Notes

- Change to `memory-bank/bolts/verification-docs-loop/checks/docs.test.mjs` approved by the coordinator.

## Dependencies

### Requires
- verifier-calibration-rerun

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| a role meets one threshold and misses the other | both values shown; the status says which threshold is missed |

## Out of Scope

- Other sections of the roles reference
