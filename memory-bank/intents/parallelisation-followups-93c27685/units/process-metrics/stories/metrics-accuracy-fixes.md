---
id: metrics-accuracy-fixes
unit: process-metrics
intent: parallelisation-followups-93c27685
status: complete
priority: should
created: 2026-10-30T15:00:00.000Z
assigned_bolt: process-metrics-questions-93c27685
implemented: true
---

# Story: metrics-accuracy-fixes

## User Story

**As a** analyst reading metrics
**I want** swallowed errors, local-time parsing, shallow clone refusal and the other deferred defects of `aidlc-metrics` fixed
**So that** numbers can be trusted

## Acceptance Criteria

- [ ] **Given** an error in a reader, **When** it occurs, **Then** it is reported, not swallowed
- [ ] **Given** local-time timestamps, a shallow clone, merge subjects with a branch name, symlinked inputs and unrounded durations, **When** metrics are computed, **Then** time is parsed as UTC or refused, a shallow clone is reported as a named limit, attribution matches the branch, symlinks are refused and durations are rounded
- [ ] **Given** the 20 process-metrics-baseline findings, **When** the unit is settled, **Then** every listed finding id ends in exactly one of `fixed` (a repro test that failed before passes after), `already closed` (the closing test is named) or `accepted` (documented limit with rationale), recorded in the implementation notes of the owning bolt

## Technical Notes

- Triage against the code of the topic branch first.

## Dependencies

### Requires
- question-events-end-to-end

### Enables
- none
