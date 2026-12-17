---
id: finish-refused-for-worker
unit: bolt-execution
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: bolt-execution-finish-isolation-93c27685
implemented: true
---

# Story: finish-refused-for-worker

## User Story

**As a** maintainer of the worker profile
**I want** `aidlc-run finish` refused under `AIDLC_ROLE=worker` before any write
**So that** a worker cannot commit in the topic worktree

## Acceptance Criteria

- [ ] **Given** `AIDLC_ROLE=worker`, **When** `aidlc-run finish <own bolt>` runs, **Then** it exits with a refusal before any write
- [ ] **Given** the worker permission profile, **When** its allow list is rendered, **Then** `aidlc-run finish` is not in it

## Technical Notes

- Tool-level enforcement point: the program refuses; the profile entry is defense in depth.

## Dependencies

### Requires
- finish-no-worktree-code

### Enables
- none
