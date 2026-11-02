---
stage: report
bolt: git-model-residuals-93c27685
created: 2026-11-02T22:40:00Z
---

# Verification Report - git-model

Written from the output of `aidlc-gate report --bolt git-model-residuals-93c27685 --json`; the finding list is in `review-findings.md`.

## Summary

- **Bolt**: git-model-residuals-93c27685
- **Base commit**: d2e6da9df40c2a664d6c4f33ab5b587350cbd245
- **Reviewed tree**: 2028d0a761ef42bd0ed7369d13b7d6710ed886d7
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-11-02T14:21:06Z) and CP-B (2026-11-02T21:19:09Z), reason `review after bolt end`, rule `single-review.recommendation`
- **Last decision**: done (single-round)
- **Findings**: 2 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 2 | 0 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |

- Changed-line coverage: 0.9479 (threshold 0.8)
- Stability runs: per `green-0-1.json`, flaky tests: none
- Mutation (advisory): not run

## Findings by Status

### OPEN

- f-2e71875c0f78 (low, confirmed): status refusal for a record that cannot be read (not parsed) is untested; the read-problem branch at `status-sources.ts:282` has no test, the parse-error branch is covered. Recommendation: accept as a test gap or defer a test with an unreadable `requirements.md`.
- f-53a7c355c1a6 (low, confirmed): the `--grep` filters of `IntegrationHistory.read` follow the user `grep.patternType` configuration; with `fixed` no commit matches. Recommendation: `fix` (add `--basic-regexp` and a real-git test under `grep.patternType=fixed`); it is a regression introduced by this bolt in the integration lookup used by `intent finish`, `bolt start` and `status`.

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
| 1 | initial | - | 617 files | CP-B recommendation (coordinator) |

## Residual Risks

- f-2e71875c0f78 and f-53a7c355c1a6 remain OPEN until settled at CP-C.

## Manual Criteria

- `git-finish-checks-and-scans#AC-2`: closed by `finish/checks-legacy-bolt.test.ts`, `state/verify-loop-legacy.test.ts`, `commands/start-legacy-unreadable.test.ts`; pending CP-C.
- `git-finish-checks-and-scans#AC-3`: closed by `ids/check-old-work-branch.test.ts`, `ids/check.test.ts`; pending CP-C.
- `git-integration-robustness#AC-1`: closed by `commands/integrate-single-merge.test.ts` (single-merge-integration#AC-2); pending CP-C.
- `git-integration-robustness#AC-4`: settlement table of the 13 FR-8 findings in `vc-03-implementation-notes.md` (5 fixed, 8 already closed, 0 accepted); pending CP-C.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt git-model-residuals-93c27685 --name report --approved-by <human>`, then `aidlc-gate complete-check`.
2 - **Fix**: settle the findings with `aidlc-gate finding`, then `aidlc-gate fix-pass` for f-53a7c355c1a6.
