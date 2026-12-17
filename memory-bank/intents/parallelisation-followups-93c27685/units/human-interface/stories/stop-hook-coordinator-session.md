---
id: stop-hook-coordinator-session
unit: human-interface
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-11-05T13:00:00.000Z
assigned_bolt: human-interface-stop-hook-coordinator-93c27685
implemented: true
---

# Story: stop-hook-coordinator-session

## User Story

**As a** coordinator running isolated bolts through workers
**I want** the stop hook of the main session not to block on a bolt that a worker runs in its own worktree
**So that** the coordinator session is not told to run the gate commands of a worker phase

## Acceptance Criteria

- [ ] **Given** a main session in the topic worktree whose active bolt is isolated (own bolt worktree, run by a worker) and in an automatic phase, **When** the session stops, **Then** the stop is allowed and no state is mutated
- [ ] **Given** a main session that executes the bolt itself (sequential session bolt) in an automatic phase, **When** it stops, **Then** the stop is still blocked once per phase entry

## Technical Notes

- `mainStop` in `integrations/specsmd/src/hook/session.ts` iterates `discoverActive` without telling a coordinator session from a bolt session. Observed: the coordinator was blocked with "Bolt <id> is in phase implementing, which runs without a human" for a bolt run by a worker.

## Dependencies

### Requires
- none

### Enables
- none
