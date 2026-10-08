---
id: red-gate-plan-criteria-coverage
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: red-gate-plan-criteria-coverage

## User Story

**As a** bolt owner
**I want** `aidlc-gate red` to pass the criteria listed in `vc-01-plan.md` to the red gate as `expectedCriteria`
**So that** a criterion that the test plan omits is a gate problem, not a silent pass

## Acceptance Criteria

- [ ] **Given** `vc-01-plan.md` lists `s#AC-1` and `s#AC-2` and the traceability block maps only `s#AC-1` to a failing test, **When** `aidlc-gate red` runs, **Then** exit code 3 and a problem that names `s#AC-2`
- [ ] **Given** every criterion of `vc-01-plan.md` is mapped or marked manual, **When** `aidlc-gate red` runs, **Then** the criteria check passes
- [ ] **Given** edge cases `s#EC-n` in `vc-01-plan.md`, **When** the criteria are parsed, **Then** they are expected like acceptance criteria
- [ ] **Given** `vc-01-plan.md` exists but lists no criterion under `## Criteria`, **When** `aidlc-gate red` runs in planned mode, **Then** a problem is reported and the gate fails; a missing `vc-01-plan.md` adds no expectation
- [ ] **Given** `aidlc-gate red --findings`, **When** it runs, **Then** the plan criteria are not required

## Technical Notes

- Origin: final review of the intent, round 1, finding F7 f-36629e11ee76. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `Edge cases: none` line | no criteria |
| the same reference in the traceability table and the properties list | listed once |
| references outside the `## Criteria` section (traceability table) | not collected |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
