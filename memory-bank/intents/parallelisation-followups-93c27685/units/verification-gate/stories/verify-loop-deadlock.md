---
id: verify-loop-deadlock
unit: verification-gate
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: verification-gate-loop-fixes-93c27685
implemented: true
---

# Story: verify-loop-deadlock

## User Story

**As a** coordinator running the verify loop
**I want** the loop not to stop in `extending-tests` without an open finding
**So that** no gate abort is needed after `decide` runs before the last disposition

## Acceptance Criteria

- [ ] **Given** the recorded sequence of bolt-execution-wiring (`decide` before the last disposition), **When** the repro test replays it, **Then** `decide` is refused while a disposition is pending, or the loop advances to the next phase when the last finding is settled
- [ ] **Given** a loop with no open finding in `extending-tests`, **When** any gate command runs, **Then** the state is reported as advanceable with the command to run

## Technical Notes

- FR-6 Must. Repro first, then the fix in `src/gate/loop/decide.ts` / `phases.ts`.

## Dependencies

### Requires
- none

### Enables
- none
