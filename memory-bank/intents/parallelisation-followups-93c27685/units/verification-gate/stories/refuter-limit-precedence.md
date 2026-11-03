---
id: refuter-limit-precedence
unit: verification-gate
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: verification-gate-limits-93c27685
implemented: true
---

# Story: refuter-limit-precedence

## User Story

**As a** developer tuning the host load
**I want** the gate configuration loader to apply the precedence of `execution.yaml` and the bolt-level `verification.max_parallel_refuters`
**So that** the limit set in `memory-bank/execution.yaml` takes effect (`execution-limits#AC-6`)

## Acceptance Criteria

- [ ] **Given** `execution.yaml` and a bolt-level `verification.max_parallel_refuters`, **When** the gate config is loaded, **Then** the documented precedence applies and the effective value is shown
- [ ] **Given** values that conflict, **When** loaded, **Then** the warning of `execution-limits#AC-6` is printed once

## Technical Notes

- Triage against the code of the topic branch first.

## Dependencies

### Requires
- gate-test-run-limits

### Enables
- none
