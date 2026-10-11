---
stage: report
bolt: lock-test-names-go-helpers
created: 2026-10-11T18:45:00Z
---

# Verification Report - lock-test-names

Written from `aidlc-gate report --bolt lock-test-names-go-helpers --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: lock-test-names-go-helpers
- **Base commit**: 337dfaa847978deaaae1613177eff1e21eff7395
- **Reviewed tree**: 47fae2f9efaf775c64a67a483eb8afd88c3ceefe (`green-1-2`)
- **Rounds**: 2 (extra rounds granted: 0)
- **Last decision**: done (`clean`)
- **Findings**: 0 OPEN, 4 FIXED, 0 REFUTED, 7 ACCEPTED (11 total: 2 medium, 6 low, 3 info)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 6 | 1 | fix (after escalation `decision-needed`) | `open-load-bearing` |
| 2 | ok | ok | ok | 5 (advisory) | 0 | done (after escalation `decision-needed`) | `clean` |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 24 planned tests: 17 `assertion`, 7 `not-implemented` | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; step `test`: `test/e2e/oscillation.test.ts` timed out at 120000 ms under load average 42 | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail; step `coverage`: 2 test files failed under load (a manual run right after passed 2213/2213) | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 0 | pass | `verification/gates/green-0-3.json` |
| red | 1 | 1 | 0 | pass (`--findings`); 6 repro tests, all `assertion` | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 3 | fail; step `test`: `test/e2e/oscillation.test.ts` timed out (overlapping run of another worktree) | `verification/gates/green-1-1.json` |
| green | 1 | 2 | 0 | pass (under the shared test lock) | `verification/gates/green-1-2.json` |

- Changed-line coverage: 0.9771 (`green-0-3`), 0.9783 (`green-1-2`); threshold 0.8
- Stability runs: 3, flaky tests: none, unreported: 0
- Mutation (advisory): not configured

## Findings by Status

### OPEN

None.

### FIXED

- `f-4c9397a295ec` (medium, `ac-not-met`): tests inside a test utility package that call its dynamic helper were never
  dynamic - fixed in round 1 fix; repro tests in `go-helpers-round1.test.ts`, `lock-go-helpers-round1.test.ts`.
- `f-712fe5aa3cd7` (medium): in-package tests of a test utility package were not widened - same fix and tests.
- `f-5280d89c61fc` (low): owner ranges classified functions by name prefix only - `go test` entry-point naming rule,
  ranges in `_test.go` files only; repro tests in `go-helpers-round1.test.ts`.
- `f-0344c63c053f` (low): import block parsing stopped at `)` inside a comment - imports read without comments;
  repro test in `go-helpers-round1.test.ts`.

### REFUTED

None.

### ACCEPTED

All approved by Egor Morozov under delegated full automation (recommended option).

- `f-68f65c17f663` (info, accepted): a widened function that fails without subtests makes the whole file fall back to
  the scan - fail-safe, names never dropped silently.
- `f-26d1db88a0fb` (info, deferred): helper packages outside `test_globs` are not read - follow-up
  `lock-test-names-docs`: document that test utility packages are detected only when they match the go `test_globs`.
- `f-8ba02580bc2a` (low, accepted): a dynamic function that stops partway through its table loop is resolved with
  partial names - `go test -json` cannot distinguish it from failing subtests; documented limitation.
- `f-de33c6e7dd84` (low, deferred): import paths written as raw string literals are not read - follow-up: read them in
  `packageDynamicRuns`; document in `lock-test-names-docs`.
- `f-a272152babc1` (low, accepted): the `Test` prefix lower-case rule has no own test - test-strength gap only.
- `f-da9f4e5fa235` (low, accepted): the amended benchmark-in-utility-package test cannot fail - test-strength gap only.
- `f-c1445df70a38` (info, accepted): directory widening includes files excluded by build constraints - fail-safe scan
  fallback with a warning.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 207 files | CP-B Egor Morozov |
| 2 | extension | f-0344c63c053f, f-4c9397a295ec, f-5280d89c61fc, f-712fe5aa3cd7 | `go-helpers-round1.test.ts`, `lock-go-helpers-round1.test.ts`, `testdata/go-subtests/selfpkg/testutil/{self_test.go,testutil.go}` | gate |
| 3 | amendment | c-c16b6370b29d (`test-wrong`) | `go-helpers.test.ts` | Egor Morozov |

## Residual Risks

- Partial subtest names of a table loop that stops partway at red (`f-8ba02580bc2a`); later epochs stay additive.
- Helper packages outside the go `test_globs` and raw-string import paths are not detected (`f-26d1db88a0fb`,
  `f-de33c6e7dd84`); tracked as follow-ups, documentation in `lock-test-names-docs`.
- Import matching by last path element over-approximates: an unrelated package with the same last element costs one
  extra `go test` run (plan decision 3).
- Green attempts failed three times on load-induced timeouts of `test/e2e/oscillation.test.ts` (120 s scenario); not a
  defect of this bolt, but the scenario is sensitive to concurrent full suites.

## Manual Criteria

None.

## Delegated Decisions

- CP-A, CP-B, finding dispositions (rounds 1 and 2), resumes and conflict `c-c16b6370b29d` (`test-wrong`): approved by
  Egor Morozov under delegated full automation, recommended options; rationale in `vc-01-plan.md` (Approved
  Deviations) and in the ledger.
- CP-C: approved by Egor Morozov (delegated, recommended option: approve).

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt lock-test-names-go-helpers --name report --approved-by <human>`, then
    `aidlc-gate complete-check --bolt lock-test-names-go-helpers` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs lock-test-names-go-helpers`
2 - **Fix now**: `aidlc-gate resume --bolt lock-test-names-go-helpers --extra-round --approved-by <human>`
3 - **Accept or defer**: `aidlc-gate finding accept ...`
