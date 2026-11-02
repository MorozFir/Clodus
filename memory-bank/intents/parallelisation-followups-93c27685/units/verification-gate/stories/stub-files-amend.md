---
id: stub-files-amend
unit: verification-gate
intent: parallelisation-followups-93c27685
status: complete
priority: should
created: 2026-10-30T15:00:00.000Z
assigned_bolt: verification-gate-loop-fixes-93c27685
implemented: true
---

# Story: stub-files-amend

## User Story

**As a** coordinator who planned `verification.stub_files` wrongly
**I want** a gate command that amends `verification.stub_files` of a running bolt before red
**So that** no abort and reinit is needed

## Acceptance Criteria

- [ ] **Given** a bolt in `planned` or `test-authoring` before red, **When** the amend command is called with a file list, **Then** the snapshot is updated and the change is logged
- [ ] **Given** a bolt after red, **When** the amend command is called, **Then** it is refused with the phase named

## Technical Notes

- Triage against the code of the topic branch first.

## Dependencies

### Requires
- verify-loop-deadlock

### Enables
- none
