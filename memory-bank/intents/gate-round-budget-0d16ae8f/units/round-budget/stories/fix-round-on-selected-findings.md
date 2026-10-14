---
id: fix-round-on-selected-findings
unit: round-budget
intent: gate-round-budget-0d16ae8f
status: complete
priority: must
created: 2026-10-11T13:29:00.000Z
assigned_bolt: round-budget-gate-0d16ae8f
implemented: true
---

# Story: fix-round-on-selected-findings

## User Story

**As a** developer supervising a verified bolt
**I want** to start a fix round for selected open findings after decide returned done
**So that** confirmed medium findings are fixed inside the bolt with the same test-first guarantees

## Acceptance Criteria

- [ ] **Given** phase reporting after decide returned done and open findings f1,f2, **When** `resume --extra-round --fix f1,f2 --approved-by <human>` runs, **Then** the phase becomes extending-tests, the extra round is counted and f1,f2 are stored as selected for fix
- [ ] **Given** an unknown or closed finding id, **When** the command runs, **Then** it fails naming the id and the state is unchanged
- [ ] **Given** selected findings without repro tests, **When** decide runs after the round, **Then** they count as work (repro required) and decide does not return done
- [ ] **Given** selected findings that are fixed or explicitly accepted, **When** decide runs, **Then** they no longer block done
- [ ] **Given** no extra round left, **When** `resume --extra-round --fix` runs, **Then** it fails with a hint to raise the budget with `aidlc-gate budget`
- [ ] **Given** `resume --extra-round` without `--fix`, **When** it runs, **Then** behaviour is unchanged

## Dependencies

### Requires
- raise-loop-budget

### Enables
- None
