---
id: gate-report-attempt-numbers
unit: gate-report-history
intent: git-workflow-followups-ba4ddd98
status: complete
priority: must
created: 2026-10-11T13:30:00.000Z
assigned_bolt: gate-report-history-attempts-ba4ddd98
implemented: true
---

# Story: gate-report-attempt-numbers

## User Story

**As a** developer
**I want** gate report files never overwritten after resume
**So that** the follow-ups of intent git-workflow-87d7fac1 are closed

## Acceptance Criteria

- [ ] **Given** a green attempt failed, then `aidlc-gate resume`, then green again, **When** the second green writes its report, **Then** it uses the next free attempt number and the first report is unchanged
- [ ] **Given** several attempts of red and green in a round, **When** `aidlc-gate report` runs, **Then** every attempt is listed

## Requirements

- FR-3
