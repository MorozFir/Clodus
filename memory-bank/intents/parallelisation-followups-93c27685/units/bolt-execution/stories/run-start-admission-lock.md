---
id: run-start-admission-lock
unit: bolt-execution
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: bolt-execution-run-state-93c27685
implemented: true
---

# Story: run-start-admission-lock

## User Story

**As a** coordinator starting bolts in parallel
**I want** admission and recording of a start under one lock
**So that** concurrent starts never exceed the limit

## Acceptance Criteria

- [ ] **Given** the limit reached by one start, **When** two starts run concurrently at the limit, **Then** exactly one is admitted
- [ ] **Given** a retry of a failed start, **When** it runs, **Then** one run record exists, not a repeated record
- [ ] **Given** a subagent worker, **When** it starts, **Then** `AIDLC_BOLT` is set

## Technical Notes

- Findings of bolt-execution-runner (f-c7caf78bc189 ... f-11faf237760d) and bolt-execution-scheduler f-819d59671d8d are triaged against the topic branch first.

## Dependencies

### Requires
- none

### Enables
- none
