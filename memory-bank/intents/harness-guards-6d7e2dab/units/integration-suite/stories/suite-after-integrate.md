---
id: suite-after-integrate
unit: integration-suite
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T15:43:38.000Z
assigned_bolt: integration-suite-run-6d7e2dab
implemented: true
---

# Story: suite-after-integrate

## User Story

**As a** a developer
**I want** the suite run on each merge
**So that** a bad combination of bolts never stays on the topic branch

## Acceptance Criteria

- [ ] **Given** a passing suite, **When** `aidlc-git integrate` runs, **Then** the merge stays, the bolt worktree and branch are removed and the result is recorded
- [ ] **Given** a failing suite, **When** `aidlc-git integrate` runs, **Then** the topic branch returns to the pre-merge commit, worktree and branch stay, and the exit is non-zero with the failed command
- [ ] **Given** a concurrent test run, **When** the suite starts, **Then** it waits on the shared test-run lock
- [ ] **Given** a command over the timeout of `verification.yaml`, **When** it runs, **Then** it is stopped and counts as a failure

## Technical Notes

- Reuse the existing rollback that returns the worktree to the pre-merge commit.
- Record the measured suite duration.

## Dependencies

### Requires
- suite-configuration

### Enables
- suite-before-finish
- suite-skip-human-only
