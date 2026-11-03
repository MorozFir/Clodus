---
id: question-log-hygiene
unit: human-interface
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: human-interface-question-path-93c27685
implemented: true
---

# Story: question-log-hygiene

## User Story

**As a** coordinator reading the question log
**I want** questions of one intent only, events committed under lock and branch check
**So that** the log is correct and bounded

## Acceptance Criteria

- [ ] **Given** questions of another intent, **When** imported, **Then** they are not added to the current log
- [ ] **Given** an events commit, **When** it runs, **Then** it holds the lock and checks the branch
- [ ] **Given** a replayed batch, **When** it repeats, **Then** back-off applies; `--timeout-ms` beyond the timer range is refused; `notify.command` is validated at load, not only in `inbox`
- [ ] **Given** the FR-4 findings, **When** the unit is settled, **Then** every listed finding id ends in exactly one of `fixed` (a repro test that failed before passes after), `already closed` (the closing test is named) or `accepted` (documented limit with rationale), recorded in the implementation notes of the owning bolt

## Technical Notes

- Triage against the code of the topic branch first.

## Dependencies

### Requires
- ask-resume-and-delivery

### Enables
- none
