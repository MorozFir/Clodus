---
id: complete-check-gate
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-loop-control
implemented: true
---

# Story: complete-check-gate

## User Story

**As a** bolt owner
**I want** `complete-check` to pass only when every completion condition holds
**So that** `bolt-complete.cjs` cannot mark an unverified bolt complete

## Acceptance Criteria

- [ ] **Given** phase `reporting`, CP-C recorded, last green on the current `reviewed_tree`, no OPEN load-bearing or needs-decision findings, all advisory medium/not-reproduced resolved, lock intact, **When** complete-check runs, **Then** exit 0
- [ ] **Given** a production file changed after the last green, **When** complete-check runs, **Then** exit 3 naming the tree mismatch
- [ ] **Given** an OPEN load-bearing finding, **When** complete-check runs, **Then** exit 3 listing it
- [ ] **Given** a modified locked test, **When** complete-check runs, **Then** exit 4
- [ ] **Given** `--json`, **When** it runs, **Then** it lists every condition with pass/fail

## Technical Notes

- Conditions: design 4.9 and 8.4 completion rule.

## Dependencies

### Requires
- decide-termination

### Enables
- bash-command-guard-hook
- loop-e2e-scenarios

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Bolt not verified type | exit 0 with `not-applicable` (hook allows upstream flow) |
| State file missing for a verified bolt | exit 3 |

## Out of Scope

- Running `bolt-complete.cjs` itself
