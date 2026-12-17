---
id: gate-test-run-limits
unit: verification-gate
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: verification-gate-limits-93c27685
implemented: true
---

# Story: gate-test-run-limits

## User Story

**As a** coordinator on a shared host
**I want** the red, green, stability and coverage runs of `aidlc-gate` to take the shared test-run lock and the worker limit
**So that** host load stays bounded without an ad-hoc lock script (`execution-limits#AC-7`, `#EC-5`)

## Acceptance Criteria

- [ ] **Given** two gates running concurrently, **When** both start a test run, **Then** the runs acquire `withTestRunLock` and proceed within the configured slots
- [ ] **Given** the configured worker limit, **When** a run starts, **Then** `--maxWorkers` carries it
- [ ] **Given** a stale lock of a dead process, **When** a run starts, **Then** the lock is reclaimed and the reclaim is logged

## Technical Notes

- Library: `src/run/scheduler/test-lock.ts`. Gate side: `src/gate/tests/run-step.ts`, `run-tests.ts`.

## Dependencies

### Requires
- none

### Enables
- none
