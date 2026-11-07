---
id: green-gate-clean-environment
unit: worker-launch
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T18:39:51.000Z
assigned_bolt: worker-launch-hardening-6d7e2dab
implemented: true
---

# Story: green-gate-clean-environment

## User Story

**As a** a worker
**I want** the green gate unaffected by my environment
**So that** I run it myself instead of the coordinator

## Acceptance Criteria

- [ ] **Given** `AIDLC_ROLE=worker` and worker settings in the environment, **When** `aidlc-gate green` runs the tests, **Then** the test processes do not inherit them
- [ ] **Given** the same tree, **When** the gate runs in a worker and in the coordinator, **Then** the results match

## Technical Notes

- In this intent 50 tests failed inside a worker terminal and passed outside it.

## Dependencies

### Requires
- none

### Enables
- none
