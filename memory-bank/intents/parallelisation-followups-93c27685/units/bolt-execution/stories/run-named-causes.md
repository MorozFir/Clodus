---
id: run-named-causes
unit: bolt-execution
intent: parallelisation-followups-93c27685
status: complete
priority: should
created: 2026-10-30T15:00:00.000Z
assigned_bolt: bolt-execution-run-state-93c27685
implemented: true
---

# Story: run-named-causes

## User Story

**As a** coordinator reading an `aidlc-run` failure
**I want** named causes instead of raw errors
**So that** the failure can be acted on

## Acceptance Criteria

- [ ] **Given** a failing `start`/`finish`/`state` call, **When** the cause is a known class (missing worktree, bad record, lock timeout, git failure), **Then** the message names the class and the path or command
- [ ] **Given** the findings of this class, **When** the unit is settled, **Then** every listed finding id ends in exactly one of `fixed` (a repro test that failed before passes after), `already closed` (the closing test is named) or `accepted` (documented limit with rationale), recorded in the implementation notes of the owning bolt

## Technical Notes

- Triage against the code of the topic branch first.

## Dependencies

### Requires
- run-finish-integration-state

### Enables
- none
