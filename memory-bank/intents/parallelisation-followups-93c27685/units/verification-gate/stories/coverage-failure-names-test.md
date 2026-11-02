---
id: coverage-failure-names-test
unit: verification-gate
intent: parallelisation-followups-93c27685
status: complete
priority: should
created: 2026-10-30T15:00:00.000Z
assigned_bolt: verification-gate-loop-fixes-93c27685
implemented: true
---

# Story: coverage-failure-names-test

## User Story

**As a** coordinator reading a failed gate
**I want** a failing coverage step to name the failing test
**So that** the cause is visible without rerunning by hand

## Acceptance Criteria

- [ ] **Given** a coverage run that fails because one test fails, **When** the gate reports the step, **Then** the report names the test and its file
- [ ] **Given** a coverage run that fails for another reason, **When** reported, **Then** the reason is named and no test name is invented

## Technical Notes

- Triage against the code of the topic branch first.

## Dependencies

### Requires
- verify-loop-deadlock

### Enables
- none
