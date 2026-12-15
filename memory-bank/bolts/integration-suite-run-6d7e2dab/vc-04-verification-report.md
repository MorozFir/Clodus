---
stage: report
bolt: integration-suite-run-6d7e2dab
created: 2026-11-06T19:10:00Z
---

# Verification Report - integration-suite

Source: `aidlc-gate report --bolt integration-suite-run-6d7e2dab --json` (phase `reporting`, round 1).

## Rounds

| Round | security | functional | edge-case | Decision | Reason | Load-bearing open |
|-------|----------|------------|-----------|----------|--------|-------------------|
| 1 | ok | ok | ok | done | single-round | 1 |

## Gate Results

| Gate | Round | Attempt | Exit | Notes |
|------|-------|---------|------|-------|
| red | 0 | 1 | 0 | planned tests failed by assertion / not-implemented |
| green | 0 | 1 | 3 | 50 failures from the worker environment (`AIDLC_ROLE=worker`, launcher file mode), unrelated to the bolt |
| green | 0 | 2 | 0 | run from the coordinator environment; reviewed tree `02753599b71832e7f5bca7841120341ae9711e4e`; changed-line coverage 0.8905 |

## Findings

Total 10: OPEN 7, REFUTED 3 (`f-3382130a758d`, `f-3a155ad01f50`, `f-a55e2bce6746`), FIXED 0, ACCEPTED 0.
By severity: high 1, medium 3, low 6.

| Id | Severity | Status | Title | Recommendation for CP-C |
|----|----------|--------|-------|-------------------------|
| `f-261489640a0a` | high | OPEN, load-bearing | Error thrown in the suite step leaves an untested merge; rerun skips the suite (`suite-after-integrate#AC-2`) | fix (fix pass) |
| `f-03d691297283` | medium | OPEN, needs disposition | finish records a pass for the tip from a dirty worktree (`suite-before-finish#AC-2`) | fix in the same pass, otherwise defer with follow-up |
| `f-86f6d08f8456` | low | OPEN, needs decision | Who counts as a worker for `--skip-suite` has two readings | human decision on the marker set; recommend defer |
| `f-a786e539796b` | low | OPEN | `integrate --continue` takes suite commands from the merged bolt | defer |
| `f-a53a0d015e49` | low | OPEN | Timeout above 2^31-1 ms kills every command | defer |
| `f-14c5d3e1df07` | low | OPEN | SHA-256 repositories cannot record suite results | defer |
| `f-180ce914227f` | low | OPEN | Lock and timeout asserted only on `runSuite` | defer |

## Test Lock

Epoch 2 (653 files). Amendment for conflict `c-d83c076cb31b` (`test-wrong`, resolved by recommendation): the fixture
passed an empty command argument; `config-suite.test.ts` and `suite.test.ts` amended for the timeout and lint.

## Residual Risks

The open findings above. `f-3a155ad01f50` (reuse of a pass with a different command list) was refuted as not required by
the spec.

## Manual Criteria

none

## Recommendation records to review at CP-C

CP-A (plan), CP-B (tests) and the procedural conflict resolution were recorded by recommendation (rule
`single-review.recommendation`, reason `review after bolt end`). Choices of the test author: a command that cannot start is
a failure; `--skip-suite` without or with a blank reason is refused; a worker refusal exits 3; a `failed` or `skipped` tip
result makes `intent finish` rerun the suite.

## CP-C Options

1. approve as is (accept or defer every open finding)
2. fix pass for `f-261489640a0a` (and `f-03d691297283`), then approve
3. accept or defer individual findings
