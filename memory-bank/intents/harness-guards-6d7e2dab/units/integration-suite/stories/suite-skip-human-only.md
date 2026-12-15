---
id: suite-skip-human-only
unit: integration-suite
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T15:43:38.000Z
assigned_bolt: integration-suite-run-6d7e2dab
implemented: true
---

# Story: suite-skip-human-only

## User Story

**As a** a developer
**I want** a recorded way to skip the suite
**So that** an unrelated failure does not block me, and the skip stays visible

## Acceptance Criteria

- [ ] **Given** `--skip-suite --reason <text>` from the terminal, **When** `aidlc-git integrate` runs, **Then** the suite is skipped and the reason is recorded
- [ ] **Given** `--skip-suite` without a reason, **When** the command runs, **Then** it refuses
- [ ] **Given** `--skip-suite` under a worker marker, **When** the command runs, **Then** it refuses by itself

## Technical Notes

- none

## Dependencies

### Requires
- suite-after-integrate

### Enables
- none
