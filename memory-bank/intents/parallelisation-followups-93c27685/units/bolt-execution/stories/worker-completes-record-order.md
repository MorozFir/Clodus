---
id: worker-completes-record-order
unit: bolt-execution
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: bolt-execution-finish-isolation-93c27685
implemented: true
---

# Story: worker-completes-record-order

## User Story

**As a** worker and coordinator
**I want** the order "worker completes the record, coordinator finishes" implemented and described
**So that** the completion commit is made with the right tools

## Acceptance Criteria

- [ ] **Given** a worker that reports done, **When** the bolt record is completed, **Then** the completion commit is made in the bolt worktree by the worker or by the coordinator with tools of the topic worktree only
- [ ] **Given** the skills and docs that describe finish, **When** read, **Then** they describe the order in both languages

## Technical Notes

- Triage against the code of the topic branch first.

## Dependencies

### Requires
- finish-no-worktree-code

### Enables
- none
