---
id: guard-findings-settlement
unit: human-interface
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: human-interface-guards-93c27685
implemented: true
---

# Story: guard-findings-settlement

## User Story

**As a** reviewer of the guard findings
**I want** each guard finding settled with the tool-level refusal named
**So that** text guards stay defense in depth

## Acceptance Criteria

- [ ] **Given** a guard finding accepted as a limit, **When** it is recorded, **Then** a test shows that the tool-level refusal under `AIDLC_ROLE=worker` (or the worker permission profile) blocks the effect, and the refusal is named
- [ ] **Given** the FR-3 findings, **When** the unit is settled, **Then** every listed finding id ends in exactly one of `fixed` (a repro test that failed before passes after), `already closed` (the closing test is named) or `accepted` (documented limit with rationale), recorded in the implementation notes of the owning bolt

## Technical Notes

- Triage against the code of the topic branch first.

## Dependencies

### Requires
- worker-read-rule-bypasses
- launcher-and-decision-guard

### Enables
- none
