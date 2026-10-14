---
stage: report
bolt: round-budget-gate-0d16ae8f
created: 2026-10-14T13:40:00Z
---

# Verification Report - round-budget

## Summary

- **Bolt**: round-budget-gate-0d16ae8f
- **Base commit**: fb32aa9ce4460fbf46575478cc183ff9022ab1bf
- **Reviewed tree**: 3410f42838d430ac4a855d097f9dac696cba9a7f
- **Rounds**: 3 (extra rounds granted: 1, max_rounds 3, max_extra_rounds 2, effective 4)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 3 FIXED, 0 REFUTED, 3 ACCEPTED (1 accepted, 2 deferred)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 6 | 1 | fix | open-load-bearing |
| 2 | ok | ok | ok | 0 | 0 | done | clean |
| 3 | ok | ok | ok | 0 | 0 | done | clean |

Round 3 is the extra round granted with `resume --extra-round --fix f-879cd561a67e` from phase `reporting`; the
selection is recorded in `selected_for_fix` (round 3, approved by Egor Morozov).

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; 1 test (bash-rules-budget AC-5) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail; 14 tests | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 3 | fail; 2 tests | `verification/gates/green-0-3.json` |
| red | 1 | 1 | 0 | pass (findings) | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |
| red | 2 | 1 | 0 | pass (findings) | `verification/gates/red-2-1.json` |
| green | 2 | 1 | 0 | pass | `verification/gates/green-2-1.json` |

- Changed-line coverage: 0.9815 (threshold 0.8); changed-branch coverage: 0.8876 (threshold 0.75)
- Flaky tests: none
- Mutation (advisory): not run

## Findings by Status

### OPEN

None

### FIXED

- `f-75e2002d0700` (medium): test gate ignores selected findings; repro tests in `commands-red-selected.test.ts`; fixed in round 2
- `f-fd48d5a8226d` (medium): `red --findings` does not demand repro tests for selected findings; same tests; fixed in round 2
- `f-879cd561a67e` (medium): `resume --fix` accepts findings outside the decide work set; repro tests in `commands-resume-selection.test.ts`; fixed in the extra round (round 3)

### REFUTED

None

### ACCEPTED

- `f-2ba507fb4b23` (low): accepted; the implementation notes were corrected; approved by Egor Morozov
- `f-66c95d5873fc` (low): deferred; follow-up "round budget polish"; approved by Egor Morozov
- `f-ac2d4004f856` (info): deferred; follow-up "round budget polish"; approved by Egor Morozov

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | CP-B | Egor Morozov |
| 2 | amendment | c-0e2be6ae8ee2 | `state.test.ts` | Egor Morozov |
| 3 | amendment | c-8542b15e2d58 | `report.test.ts` | Egor Morozov |
| 4 | amendment | c-32b9289e7e35 | `gate-cli.test.ts` | Egor Morozov |
| 5 | extension | f-75e2002d0700, f-fd48d5a8226d | `commands-red-selected.test.ts` | gate |
| 6 | extension | f-879cd561a67e | `commands-resume-selection.test.ts` | gate |

## Residual Risks

- `f-66c95d5873fc`: the first fix round after `done` escalates as no-progress when work remains; tracked as "round budget polish".
- `f-ac2d4004f856`: the sum of limit and added amount is not checked to be a safe integer; tracked as "round budget polish".

## Manual Criteria

None
