---
id: spec-test-conflict-channel
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-loop-control
implemented: true
---

# Story: spec-test-conflict-channel

## User Story

**As a** implementer role
**I want** `aidlc-gate conflict` to record a SPEC_TEST_CONFLICT and stop the loop for a human decision
**So that** a wrong test is fixed by its owner instead of being worked around

## Acceptance Criteria

- [ ] **Given** phase `implementing`, **When** `conflict --test <id> --ref <criterion> --reason <text>` runs, **Then** `conflicts.json` gets an open record `c-<hash>` and phase becomes `awaiting-human`
- [ ] **Given** an open conflict, **When** `conflict resolve --as test-wrong --approved-by <name>` runs, **Then** phase becomes `extending-tests` and an amendment right for the listed test files is recorded for the next lock
- [ ] **Given** an open conflict, **When** `conflict resolve --as spec-wrong` runs, **Then** the bolt is aborted with reason and the next step points to `bolt-replan`
- [ ] **Given** an open conflict, **When** `decide` runs, **Then** it escalates with reason `conflict`

## Technical Notes

- Design 4.6 step 2; amendment recorded in `test-lock.json` `amendments` with `kind: amendment`.

## Dependencies

### Requires
- loop-state-and-phases

### Enables
- implementer-agent
- loop-e2e-scenarios

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Conflict for a test id not in the lock | exit 2 |
| Resolve invoked from a subagent | denied by hook (bash-command-guard-hook) |
| `implementation-wrong` resolution | phase back to `implementing` |

## Out of Scope

- Editing stories (inception)
