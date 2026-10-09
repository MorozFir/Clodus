---
id: reject-plan-and-report-checkpoints
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
status: complete
priority: must
created: 2026-10-09T12:42:17.000Z
assigned_bolt: checkpoint-reject-gate-eaffd9bd
implemented: true
---

# Story: reject-plan-and-report-checkpoints

## User Story

**As a** bolt owner at CP-A or CP-C
**I want** `checkpoint --name plan|report --reject` to record a rejection without changing the phase
**So that** a rejected plan or report is on record and can be approved after changes

## Acceptance Criteria

- [ ] **Given** phase `planning` and no `plan` checkpoint, **When** `checkpoint --name plan --reject --reason r --approved-by h` runs, **Then** exit 0, phase `planning`, `plan` checkpoint not recorded
- [ ] **Given** phase `reporting` and no `report` checkpoint, **When** `--name report --reject` runs, **Then** exit 0, phase `reporting`, `report` checkpoint not recorded
- [ ] **Given** a rejected `plan`, **When** `checkpoint --name plan --approved-by h` runs, **Then** exit 0 and the checkpoint is recorded
- [ ] **Given** a wrong phase for the named checkpoint, **When** the reject runs, **Then** exit 2; nothing changed

## Requirements

- FR-2

## Technical Notes

- None

## Dependencies

### Requires
- None

### Enables
- record-checkpoint-rejection
