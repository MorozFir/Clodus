---
id: decide-termination
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-loop-control
implemented: true
---

# Story: decide-termination

## User Story

**As a** bolt owner
**I want** `decide` to return `done | fix | escalate` with reason codes in the fixed order of design 4.8
**So that** the loop is bounded and stops on no-progress or oscillation instead of churning

## Acceptance Criteria

- [ ] **Given** an empty load-bearing set and all roles ok, **When** decide runs, **Then** decision `done`, reason `clean`, exit 0
- [ ] **Given** open load-bearing findings in round 1 of 3, **When** decide runs, **Then** decision `fix`, exit 3, round counter prepared
- [ ] **Given** round 3 with open load-bearing findings, **When** decide runs, **Then** decision `escalate`, reason `budget`, exit 6, phase `awaiting-human`
- [ ] **Given** round 2 with `|LB(2)| >= |LB(1)|`, **When** decide runs, **Then** decision `escalate`, reason `no-progress`
- [ ] **Given** a regression record, **When** decide runs, **Then** decision `escalate`, reason `oscillation`, even if other rules would allow `fix`
- [ ] **Given** `resume --extra-round --approved-by` after budget escalation, **When** it runs, **Then** max rounds increases by one up to `max_extra_rounds` and phase returns to `extending-tests`
- [ ] **Given** `finding accept`/`escalate`/`abort` commands, **When** they run, **Then** they update ledger/state as in design 4.8-4.9 with approver recorded

## Technical Notes

- Table-driven tests for each row of design 4.8 including precedence.

## Dependencies

### Requires
- loop-state-and-phases

### Enables
- complete-check-gate
- loop-e2e-scenarios

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Verifier role failed | escalate `verifier-failure` even with empty LB |
| `needs_decision` finding | escalate `decision-needed` |
| Extra round already used | `resume --extra-round` exits 2 |

## Out of Scope

- Cost accounting per round
