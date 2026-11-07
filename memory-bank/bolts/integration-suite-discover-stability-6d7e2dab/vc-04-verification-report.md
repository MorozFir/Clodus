---
stage: report
bolt: integration-suite-discover-stability-6d7e2dab
created: 2026-11-07T08:00:00Z
---

# Verification Report - integration-suite

Source: `aidlc-gate report --bolt integration-suite-discover-stability-6d7e2dab --json`. The finding ledger is `review-findings.md`.

## Summary

- **Bolt**: integration-suite-discover-stability-6d7e2dab
- **Base commit**: 7d6c3b8a82c8a63e52dfd568fba0a5cc513fdad9
- **Reviewed tree**: a9cb3ec5b85d793d83bb148195eb8d1c2caca896
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (`plan`, 2026-11-06T20:20:38Z) and CP-B (`tests`, 2026-11-06T20:33:42Z), both `approved_by: recommendation`, `decided_by: coordinator`, level `assisted`, rule `single-review.recommendation`, reason `review after bolt end`. No gate resume and no procedural conflict.
- **Last decision**: done (`single-round`)
- **Findings**: 0 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 0 | 0 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; 12 planned tests failing, including regression tests that pass before the change | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 3 | fail; planned test `discover.test.ts::discover command > any candidate id is rejected exactly when it fails the id pattern (property)` | `verification/gates/red-0-2.json` |
| red | 0 | 3 | 0 | pass | `verification/gates/red-0-3.json` |
| green | 0 | 1 | 0 | pass; lock epoch 1 | `verification/gates/green-0-1.json` |

- Red attempts 1 and 2 failed because regression tests that already pass before the change were listed as planned tests. They moved to the section "Regression guards" of `vc-02-test-plan.md`, and `discover-reserved-ids#AC-3` became manual.
- Changed-line coverage: 1 (green attempt 1)
- Stability runs: `discover.test.ts` passed 20 of 20 consecutive runs, twice (reported by the coordinator); flaky tests: none
- Mutation: not reported by the gate

## Findings by Status

### OPEN

None

### FIXED

None

### REFUTED

None

### ACCEPTED

None

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 655 files | CP-B recommendation (coordinator) |

No amendments.

## Residual Risks

- None reported by the gate.
- The reserved ids are rejected at candidate parsing. The existing guard on stored keys (`scanForbiddenKeys`) is unchanged and is covered by regression tests only; this is the basis for the manual `AC-3`.
- Counterexample for the random failure: seed -1702337130, input `["__proto__"]` (recorded in `vc-03-implementation-notes.md`).

## Manual Criteria

- `discover-reserved-ids#AC-1`: counterexample (seed -1702337130, id `__proto__`, rejected with exit 5 by the later check while the oracle expected exit 0) is recorded in `vc-03-implementation-notes.md`; pending CP-C reading.
- `discover-reserved-ids#AC-3`: the guard already exists in `scanForbiddenKeys`; regression tests in `reserved-ids.test.ts` pass before and after the change; pending CP-C.
- `discover-reserved-ids#AC-4`: `discover.test.ts` passed 20 of 20 consecutive runs, twice (coordinator); stability re-runs of the green gate passed; pending CP-C.

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt integration-suite-discover-stability-6d7e2dab --name report --approved-by <human>`, then `aidlc-gate complete-check --bolt integration-suite-discover-stability-6d7e2dab` and `node .specsmd/aidlc/scripts/bolt-complete.cjs integration-suite-discover-stability-6d7e2dab`
2 - **Fix pass**: not applicable, no findings
3 - **Accept**: not applicable, no findings
4 - **Defer**: not applicable, no findings
