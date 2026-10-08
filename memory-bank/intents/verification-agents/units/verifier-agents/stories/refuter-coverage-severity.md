---
id: refuter-coverage-severity
unit: verifier-agents
intent: verification-agents
status: complete
priority: must
created: 2026-10-08T15:33:48.000Z
assigned_bolt: verifier-agents-tuning
implemented: true
---

# Story: refuter-coverage-severity

## User Story

**As a** maintainer of the verification loop
**I want** the finding refuter to apply the severity rubric to coverage findings and to use a backstop argument only
where the backstop covers the target
**So that** inflated test-gap severities are lowered and real defects of loop state files are not lowered on a false
premise

## Acceptance Criteria

- [ ] **AC-1**: **Given** a confirmed coverage or test-gap finding (`missing-test`, `weak-assertion`, `missing-property-test`), **When** the refuter decides `severity_adjustment`, **Then** it applies the coverage rule of the `aidlc-findings-format` severity rubric: `lower-one` from `medium` to `low` when the main behavior of the criterion is observed by an assertion, `none` for an oracle that lets the main behavior regress or a missing property test of an invariant criterion
- [ ] **AC-2**: **Given** an argument that another mechanism (a backstop) limits the harm, **When** it is used to lower severity or to refute, **Then** the refuter first checks that the mechanism covers the cited target; the role names the example that the test lock covers locked test files only and not `verification/state.json` or `verification/findings.json`
- [ ] **AC-3**: **Given** the changed role definition, **When** the existing worker checks run, **Then** structure and output rules still hold

## Technical Notes

- Origin: report 2026-10-06, recommendation 5 (the refuter never lowered a coverage finding); final review round 1, role
  assessment of the refuter ("lock hash is the backstop" used for targets the lock does not cover).

## Dependencies

### Requires
- finding-refuter-agent
- functional-severity-root-cause

### Enables
- verifier-calibration-rerun

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| coverage finding already reported as `low` | `severity_adjustment: none` (the role never raises severity) |
| backstop covers the target (test file edit detected by the lock hash) | the argument may lower severity |

## Out of Scope

- Changes to the tally rule of `aidlc-gate`
