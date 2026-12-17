---
id: suite-before-finish
unit: integration-suite
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T15:43:38.000Z
assigned_bolt: integration-suite-run-6d7e2dab
implemented: true
---

# Story: suite-before-finish

## User Story

**As a** a developer
**I want** `intent finish` refused without a green tip
**So that** an MR is never prepared from an untested branch

## Acceptance Criteria

- [ ] **Given** a passing result for the tip, **When** `aidlc-git intent finish` runs, **Then** no new suite run starts
- [ ] **Given** no result for the tip, **When** `aidlc-git intent finish` runs, **Then** the suite runs and a failure refuses the finish
- [ ] **Given** a commit after the recorded result, **When** `aidlc-git intent finish` runs, **Then** the old result is ignored

## Technical Notes

- none

## Dependencies

### Requires
- suite-after-integrate

### Enables
- none
