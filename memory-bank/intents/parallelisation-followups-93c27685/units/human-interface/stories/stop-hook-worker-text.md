---
id: stop-hook-worker-text
unit: human-interface
intent: parallelisation-followups-93c27685
status: planned
priority: must
created: 2026-11-05T15:00:00.000Z
assigned_bolt: human-interface-stop-hook-worker-text-93c27685
implemented: false
---

# Story: stop-hook-worker-text

## User Story

**As a** worker running a bolt for a coordinator
**I want** the stop hook feedback to name the step that belongs to me
**So that** I am not told to run a gate command that only the coordinator may run

## Acceptance Criteria

- [ ] **Given** a worker session (`AIDLC_ROLE=worker`) that stops in a phase whose next command is run by the coordinator (for example `aidlc-gate green` in phase implementing), **When** the stop hook blocks, **Then** the feedback tells the worker to send the coordinator message that asks for that command and to wait, and does not tell it to run the command
- [ ] **Given** a worker session in a phase whose next command the worker runs itself, or a session that executes a bolt itself (no worker marker), **When** the stop hook blocks, **Then** the feedback is unchanged

## Technical Notes

- `stopReason` and `mainStop` in `integrations/specsmd/src/hook/session.ts`. Observed in a worker session: "Bolt <id> is in phase implementing, which runs without a human. Continue with: aidlc-gate green --bolt <id>", while the worker brief forbids running green. The earlier stop-hook bolts (coordinator, session-identity) addressed the coordinator session by mistake; the `runsElsewhere` skip of `human-interface-stop-hook-coordinator-93c27685` stays unless it is shown to contradict a test.

## Dependencies

### Requires
- none

### Enables
- none
