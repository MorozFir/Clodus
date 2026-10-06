---
id: session-resume-context-hook
unit: verification-gates
intent: verification-agents
status: complete
priority: should
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-hooks
implemented: true
---

# Story: session-resume-context-hook

## User Story

**As a** construction session after resume, clear or compaction
**I want** `aidlc-hook stop` and `aidlc-hook session-start` to prevent silent stops mid-loop and to inject the loop state on resume
**So that** automatic phases are not abandoned and a fresh context continues from files

## Acceptance Criteria

- [ ] **Given** an active bolt in phase `verifying` not awaiting a human, **When** the main session tries to stop, **Then** the hook blocks once per phase entry with the next required command
- [ ] **Given** phase `awaiting-human`, **When** the session stops, **Then** allow
- [ ] **Given** `SessionStart` with matcher `compact`, **When** the hook runs, **Then** it returns `additionalContext` with bolt id, phase, round, open load-bearing count and next step
- [ ] **Given** no active bolt, **When** either hook runs, **Then** allow / no output

## Technical Notes

- Design 6.5.

## Dependencies

### Requires
- decide-termination

### Enables
- hooks-settings-wiring

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| User interrupts deliberately | second stop allowed (block once) |
| State file unreadable | allow and log to stderr |

## Out of Scope

- Notifications to external systems
