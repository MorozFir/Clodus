---
stage: report
bolt: verification-gate-limits-93c27685
created: 2026-11-03T05:30:00Z
---

# Verification Report - verification-gate

Values are quoted from `aidlc-gate report --bolt verification-gate-limits-93c27685 --json`; the finding list is in `review-findings.md`.

## Summary

- **Bolt**: verification-gate-limits-93c27685
- **Base commit**: 3fcd746086ab91623961b50180079d2c11b1244c
- **Reviewed tree**: f62410f3c9ccb9d759ee5ca7ba71bbb30c400a25
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-11-02T23:13:28Z), CP-B (2026-11-02T23:39:54Z), conflict c-a98d66812d86 resolved test-wrong (procedural), two gate resumes (procedural), all with reason `review after bolt end`
- **Last decision**: done (single-round)
- **Findings**: 10 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 10 | 0 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; all 24 planned tests `missing` (test ids lacked the `integrations/specsmd/` prefix) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 3 | fail; same cause | `verification/gates/red-0-2.json` |
| red | 0 | 3 | 0 | pass | `verification/gates/red-0-3.json` |
| green | 0 | 1 | 3 | fail; timeout of `test/e2e/oscillation.test.ts` under load | `verification/gates/green-0-1.json` |
| green | 0 | 2-6 | 3 | fail; nested test runs waited for a slot of the shared lock held by the outer gate (`run-step.test.ts`, `worker-role.test.ts`) | `verification/gates/green-0-2.json` .. `green-0-6.json` |
| green | 0 | 7 | 0 | pass (reviewed tree f62410f3) | `verification/gates/green-0-7.json` |

- Changed-line coverage: 0.9635 (threshold 0.8)
- Stability runs and flaky tests: see `green-0-7.json`; none reported
- Mutation (advisory): not run

## Findings by Status

### OPEN

Medium (needs disposition):

- `f-1317fbd2d6a3` medium: any `git rev-parse` failure silently runs the test command without the lock (`test-run-limits.ts:181`, `gate-test-run-limits#AC-1`).

Needs decision (low):

- `f-279af122296b`: mutation step runs the test suite outside the lock (`green.ts:575`).
- `f-df8ec8361fc1`: worker pool options in `vitest.config` override the injected `--maxWorkers`.
- `f-f861115a451f`: precedence of the bolt override vs `execution.yaml` and what counts as a conflict.

Advisory (low):

- `f-623463950e47`: reclaimed locks reach stderr and `withGateTestRun` only, not a step `detail.reclaimed` as planned in design 4.
- `f-8d0efe2d9888`: re-entrant bypass through `AIDLC_TEST_RUN_SLOT` is unplanned and has no direct test (severity lowered from medium by triage).
- `f-d7497196ea59`: catch-all in `commonDirOf` turns a git failure into an unlocked run (same location as `f-1317fbd2d6a3`).
- `f-ebb1f8c23e7c`: `withWorkers` matches any argument with basename `vitest`.
- `f-f6a96b62aed2`: reclaim log is a pre-check that can diverge from the takeover rule of `withLock`.
- `f-ff7956b4a3d7`: `boltRefuters` comment claims the `loop` form wins as in the override merge; the merge is order-dependent.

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
| 1 | initial | - | 626 files | CP-B recommendation (coordinator) |
| 2 | amendment | c-a98d66812d86 (test-wrong, three unnecessary type assertions removed for lint) | `test-run-limits.test.ts` (and `refuter-precedence.test.ts` cast) | coordinator (procedural, review after bolt end) |

## Residual Risks

- Silent unlocked run when the git common directory cannot be resolved (`f-1317fbd2d6a3`, `f-d7497196ea59`): host load bound is not enforced in that case.
- The mutation step and a `vitest.config` pool setting can bypass the lock or the worker limit (`f-279af122296b`, `f-df8ec8361fc1`).
- The re-entrancy marker was added after five green failures and is exercised only by the green gate (`f-8d0efe2d9888`).

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt verification-gate-limits-93c27685 --name report --approved-by <human>`, then `aidlc-gate complete-check` and `bolt-complete.cjs`, after the findings above are settled
2 - **Fix pass**: no finding is eligible (no confirmed high/critical security finding, no load-bearing ac-not-met finding)
3 - **Accept** / 4 - **Defer**: `aidlc-gate finding accept --bolt verification-gate-limits-93c27685 --finding <f-id> --kind accepted|deferred ... --approved-by <human>`
