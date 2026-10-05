---
id: green-gate-changed-line-coverage
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-test-gates
implemented: true
---

# Story: green-gate-changed-line-coverage

## User Story

**As a** orchestrating construction session
**I want** `green` to run tamper check, build, typecheck, lint, full tests, stability reruns, changed-line coverage and optional mutation
**So that** the implementation is accepted only on executable evidence

## Acceptance Criteria

- [ ] **Given** a clean implementation, **When** green runs, **Then** every step passes, `reviewed_tree` is recorded and exit is 0
- [ ] **Given** a failing test, **When** green runs, **Then** it exits 3 listing failing tests
- [ ] **Given** a test that flips across `stability_runs`, **When** green runs, **Then** it exits 3 with `flaky`
- [ ] **Given** lcov or Go coverprofile and `git diff -U0 base_commit`, **When** changed-line coverage is computed, **Then** only added/changed lines of `production_globs` count and the ratio is compared with thresholds
- [ ] **Given** `mutation.mode: advisory` and surviving mutants, **When** green runs, **Then** it passes and records advisory `surviving-mutant` items; in `gate` mode it exits 3
- [ ] **Given** any tamper, **When** green runs, **Then** it exits 4 before running tests

## Technical Notes

- Design 4.14; report schema `aidlc-gate-report/v1`.

## Dependencies

### Requires
- test-lock-and-tamper-check

### Enables
- loop-state-and-phases
- complete-check-gate

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| No production lines changed | coverage step reports `n/a` and passes |
| Coverage format lacks branches | branch threshold skipped and noted |
| Deleted production file | excluded from coverage, included in diff for verifiers |

## Out of Scope

- Whole-repository coverage policy
