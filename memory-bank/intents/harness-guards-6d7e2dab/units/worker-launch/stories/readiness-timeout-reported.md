---
id: readiness-timeout-reported
unit: worker-launch
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T18:39:51.000Z
assigned_bolt: worker-launch-hardening-6d7e2dab
implemented: true
---

# Story: readiness-timeout-reported

## User Story

**As a** a coordinator
**I want** a readiness timeout reported by real code
**So that** a stuck start is never silent

## Acceptance Criteria

- [ ] **Given** `orca terminal wait` times out, **When** the launch runs through the production path, **Then** the failure names the terminal
- [ ] **Given** the skill text, **When** it is read, **Then** the wait timeout is below the command timeout it names

## Technical Notes

- Findings f-dba1dd449184, f-fd42c4e2ecd4.

## Dependencies

### Requires
- none

### Enables
- none
