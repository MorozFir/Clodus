---
id: record-checkpoint-rejection
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
status: complete
priority: must
created: 2026-10-09T12:42:17.000Z
assigned_bolt: checkpoint-reject-gate-eaffd9bd
implemented: true
---

# Story: record-checkpoint-rejection

## User Story

**As a** reviewer of a bolt
**I want** every rejection recorded in the loop state history and reflected by `status` and `next`
**So that** the audit trail shows who rejected what and why

## Acceptance Criteria

- [ ] **Given** any successful reject, **When** `verification/state.json` is read, **Then** the history has an entry `checkpoint-rejected` with checkpoint name, approver, reason and time, and the state validates against `loop-state.schema.json`
- [ ] **Given** a CP-B reject, **When** `aidlc-gate status --json` runs, **Then** `next` is `aidlc-gate red --bolt <id>`
- [ ] **Given** a state file written before this change (no rejections), **When** it is loaded, **Then** it is valid
- [ ] **Given** a bolt with rejections in its history, **When** `report` and `complete-check` run, **Then** they behave as without rejections

## Requirements

- FR-3

## Technical Notes

- None

## Dependencies

### Requires
- reject-tests-checkpoint
- reject-plan-and-report-checkpoints

### Enables
- guard-checkpoint-reject
