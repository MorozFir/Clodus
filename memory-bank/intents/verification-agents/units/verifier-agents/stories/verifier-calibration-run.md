---
id: verifier-calibration-run
unit: verifier-agents
intent: verification-agents
status: complete
priority: should
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verifier-agents-calibration
implemented: true
---

# Story: verifier-calibration-run

## User Story

**As a** maintainer of the verification loop
**I want** a runbook and a first dated calibration report per role
**So that** thresholds and prompt changes are tuned against measured recall and precision

## Acceptance Criteria

- [ ] **Given** the runbook `memory-bank/verification-calibration/runbook.md`, **When** it is followed, **Then** each role runs on every fixture 3 times; outputs are ingested and tallied with `aidlc-gate` into a scratch bolt directory
- [ ] **Given** the run results, **When** they are scored, **Then** the report gives per role recall on seeded defects, precision on clean controls, pass^3 consistency and refuter agreement with labels
- [ ] **Given** the report, **When** it is saved, **Then** it is stored as `reports/<YYYY-MM-DD>-calibration.md` with model versions and prompt file hashes

## Technical Notes

- Acceptance thresholds are open question Q9; the report recommends values.

## Dependencies

### Requires
- seeded-defect-corpus
- decide-termination

### Enables
- verifier-roles-reference

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| A role exceeds `maxTurns` | recorded as failure in the report |
| Non-deterministic outputs | pass^3 captures consistency; no averaging that hides failures |

## Out of Scope

- Automated nightly calibration (operations)
