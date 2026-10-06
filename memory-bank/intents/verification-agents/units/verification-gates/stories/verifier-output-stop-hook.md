---
id: verifier-output-stop-hook
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-hooks
implemented: true
---

# Story: verifier-output-stop-hook

## User Story

**As a** orchestrating construction session
**I want** `aidlc-hook subagent-stop` to keep a verifier or refuter from finishing without a schema-valid output file
**So that** every round has complete, machine-readable outputs or an explicit role failure

## Acceptance Criteria

- [ ] **Given** `agent_type: aidlc-functional-verifier` and a missing output file, **When** the subagent stops, **Then** the hook returns `decision: block` with the expected path
- [ ] **Given** an invalid output, **When** the subagent stops, **Then** block with the schema errors from the ledger validator
- [ ] **Given** a second stop of the same `agent_id` still invalid, **When** the hook runs, **Then** allow and mark the role `failed` for the round in `state.json`
- [ ] **Given** a valid output, **When** the subagent stops, **Then** allow
- [ ] **Given** a worker role (test author, implementer), **When** it stops, **Then** allow

## Technical Notes

- Expected paths registered via `aidlc-gate expect` or derived from role + round (design 6.4); honors `stop_hook_active` when present.

## Dependencies

### Requires
- findings-schema-validation
- loop-state-and-phases

### Enables
- hooks-settings-wiring

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Unknown `agent_type` | allow |
| Two parallel verifiers of the same role | distinct `agent_id`s, each tracked |

## Out of Scope

- Re-spawning failed verifiers (orchestrator)
