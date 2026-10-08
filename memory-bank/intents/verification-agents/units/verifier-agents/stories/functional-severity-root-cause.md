---
id: functional-severity-root-cause
unit: verifier-agents
intent: verification-agents
status: complete
priority: must
created: 2026-10-08T15:33:48.000Z
assigned_bolt: verifier-agents-tuning
implemented: true
---

# Story: functional-severity-root-cause

## User Story

**As a** maintainer of the verification loop
**I want** the functional verifier to grade coverage findings by what a regression would cost and to report one finding
per root cause
**So that** clean code with small test gaps does not send a bolt into a fix round and one missing deliverable does not
become one finding per criterion

## Acceptance Criteria

- [ ] **AC-1**: **Given** a criterion whose main behavior is observed by an assertion, **When** one of its clauses or a story edge case has no test, **Then** the functional role definition and the severity rubric of `aidlc-findings-format` rate the coverage finding `low`
- [ ] **AC-2**: **Given** a coverage finding, **When** its severity is chosen, **Then** `medium` is used only for a test oracle that would let the main behavior of the criterion regress unnoticed and for a missing property test of an invariant criterion; the rule is stated in the role `<severity_rubric>` and in the skill
- [ ] **AC-3**: **Given** several criteria that fail for one cause (for example a deliverable owned by another bolt is missing), **When** the report is written, **Then** it holds one finding that lists every affected criterion reference, or one `needs_decision` item, not one finding per criterion
- [ ] **AC-4**: **Given** a question of scope or completion (work assigned to another bolt, a deferred story), **When** it is reported, **Then** it is a `needs_decision: true` finding rather than an `ac-not-met` verdict per criterion
- [ ] **AC-5**: **Given** the changed role definition, **When** the existing role checks run, **Then** structure rules still hold (ten sections in order, <= 200 lines, emphasis at most once, report and do_not_report examples)

## Technical Notes

- Origin: report 2026-10-06, recommendation 3 (9 medium coverage findings on clean controls); final review round 1, role
  assessment of the functional role (one root cause split into six medium findings).
- Test-first: acceptance checks in `memory-bank/bolts/verifier-agents-tuning/checks/` are written and observed failing
  before the role definition and the skill change.

## Dependencies

### Requires
- functional-verifier-agent
- findings-format-skill

### Enables
- verifier-calibration-rerun

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| a criterion whose only test asserts nothing about its main behavior | `weak-assertion`, `medium` (the main behavior can regress) |
| an invariant criterion ("never", "always", "for any") without a property test | `missing-property-test`, `medium` |
| a criterion not met for a case the story names | `ac-not-met`, severity unchanged (`high` per rubric) |

## Out of Scope

- Changes to the security verifier and the edge-case auditor
