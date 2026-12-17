---
id: suite-error-rolls-back
unit: integration-suite
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T18:57:22.000Z
assigned_bolt: integration-suite-hardening-6d7e2dab
implemented: true
---

# Story: suite-error-rolls-back

## User Story

**As a** a developer
**I want** an error in the suite step handled like a failed suite
**So that** no merge stays on the topic branch untested

## Acceptance Criteria

- [ ] **Given** the suite step throws after the merge, **When** `aidlc-git integrate` runs, **Then** the topic branch returns to the pre-merge commit and the bolt worktree and branch stay
- [ ] **Given** a rerun after such an error, **When** `aidlc-git integrate` runs, **Then** the suite runs before the bolt branch is removed

## Technical Notes

- Finding f-261489640a0a.

## Dependencies

### Requires
- none

### Enables
- none
