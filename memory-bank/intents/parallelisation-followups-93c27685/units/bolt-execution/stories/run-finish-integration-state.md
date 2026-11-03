---
id: run-finish-integration-state
unit: bolt-execution
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: bolt-execution-run-state-93c27685
implemented: true
---

# Story: run-finish-integration-state

## User Story

**As a** coordinator integrating bolts
**I want** finishes serialized per topic worktree and the integration outcome recorded exactly
**So that** a run that was not merged is not reported as finished

## Acceptance Criteria

- [ ] **Given** `bolt_integration: pr`, **When** `finish` runs, **Then** the bolt is not taken as merged
- [ ] **Given** a non-zero exit of `aidlc-git integrate`, **When** `finish` handles it, **Then** the run stays active with the reason
- [ ] **Given** a successful finish, **When** it completes, **Then** run status `integrated` is written, after the events commit and with a refusal of that commit reported, not swallowed
- [ ] **Given** two finishes in one topic worktree, **When** they run in parallel, **Then** they are serialized

## Technical Notes

- Findings of bolt-execution-wiring (f-73cc62097fa7 ... f-fd0c90407ed0).

## Dependencies

### Requires
- run-start-admission-lock

### Enables
- none
