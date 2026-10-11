---
stage: report
bolt: lock-test-names-go-subtests
created: 2026-10-11T14:37:46Z
---

# Verification Report - lock-test-names

Written from `aidlc-gate report --bolt lock-test-names-go-subtests --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: lock-test-names-go-subtests
- **Base commit**: 34664007ab40dc77f8102742dac89bf46f3e2f1f
- **Reviewed tree**: e83a08c4e5d2420dcfd72347e6b9d6e776d906ae (green-1-1)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 7 FIXED, 0 REFUTED, 6 ACCEPTED (total 13; medium 10, low 3)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 8 | 1 | escalate | decision-needed |
| 2 | ok | ok | ok | 5 | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 21 tests: 16 not-implemented, 5 assertion | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; step `coverage` (1 failed of 2147 under machine load average 40-48; test step passed) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass | `verification/gates/green-0-2.json` |
| red (findings) | 1 | 1 | 0 | pass; 20 tests assertion, 7 findings linked, 0 not-reproduced | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.9069 (green-0-2), 0.9045 (green-1-1); threshold 0.8
- Stability runs: 3, tests 21 (green-0-2) and 39 (green-1-1), flaky tests: none
- Mutation (advisory): skipped, not configured

## Findings by Status

### OPEN

None.

### FIXED

All fixed in round 1 extension (lock epoch 2), confirmed resolved in round 2:

- `f-1a5820b0dcd4` medium - A run that panics or stops early is accepted as a complete subtest listing
- `f-b7a67b7878c6` medium (load-bearing, ac-not-met) - Truncated go test run (panic, failfast) is accepted as a complete name list
- `f-3cabca02f04c` medium - Dynamic t.Run in a helper function is counted but neither resolved nor reported
- `f-4ae4bfc717fb` medium - Any `.Run()` call, including zero-argument and non-testing receivers, counts as dynamic t.Run
- `f-9030ed8157fb` medium (decision) - Definition of a dynamic t.Run call: starts-with-literal vs non-literal name
- `f-9d1ae9ef1350` medium - TestMain with m.Run() is treated as a dynamic function and always falls back
- `f-bc940728e776` medium (decision) - t.Run name built from a literal prefix is treated as literal and locked wrong

Repro tests: `go-subtests-round1.test.ts`, `lock-go-subtests-round1.test.ts` (ids in the "Extensions" section of
`vc-02-test-plan.md`).

### REFUTED

None.

### ACCEPTED

All approved by Egor Morozov (delegated full automation, recommended option).

- `f-df57836e4436` low, deferred - A transient run failure flips a Go file to scan and skips the additive name check.
  Rationale: runner->scan transition skipping the name comparison is the approved behaviour of
  additive-check-name-source EC-1 and is warned. Follow-up: lock-test-names-unreported-signal - fail closed or
  surface a runner->scan transition of a changed locked Go file.
- `f-d8a1a56fb10d` low, accepted - Implementation notes said helper dynamic calls do not trigger a run. Rationale:
  `vc-03-implementation-notes.md` corrected.
- `f-ea2a3a229f29` low, accepted - A test output line starting with `panic: ` is taken as an aborted run. Rationale:
  fail-safe direction, the package falls back to the scan with a warning; no wrong runner names are locked.
- `f-de18b832064f` medium, deferred - A dynamic test that fails before its t.Run loop is locked as runner with no
  cases. Rationale: no extra round left; not load-bearing; the cases are absent as before this bolt. Follow-up: treat a
  dynamic Go function reported without any subtest as not obtained, or re-read names from the green report.
- `f-40a106b8c693` medium, deferred - A table test whose t.Run lives in a helper of another file is silently
  unresolved. Rationale: no extra round left; keeps the pre-bolt scan behaviour. Follow-up: detect dynamic t.Run per
  Go package (other `_test.go` files, testutil packages) or count such tests as unresolved.
- `f-d17a9d7b82e5` medium, deferred - A dynamic b.Run in a benchmark makes literal-only tests of the file dynamic.
  Rationale: no extra round left; effect is an extra run with names equal to the literal names, or a scan fallback
  with a warning. Follow-up: treat Benchmark/Fuzz/Example functions as owner ranges.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 183 files | CP-B Egor Morozov |
| 2 | extension | f-1a5820b0dcd4, f-3cabca02f04c, f-4ae4bfc717fb, f-9030ed8157fb, f-9d1ae9ef1350, f-b7a67b7878c6, f-bc940728e776 | `go-subtests-round1.test.ts`, `lock-go-subtests-round1.test.ts` | gate |
| 3 | amendment | conflict `c-f9119d01157d` (test-wrong) | `lock-go-subtests-round1.test.ts` | Egor Morozov |

## Escalations and Conflicts

- 2026-10-11T13:59:41Z `decision-needed` (round 1): resolved by one extra round; the decisions are recorded in
  "Approved Deviations" of `vc-01-plan.md` (decision 5 replaced).
- 2026-10-11T14:08:38Z `conflict` `c-f9119d01157d`: five round-1 lock tests asserted no warning at all, contrary to
  plan decision 6 (the `commands.list is not configured` warning of the go profile stays); resolved `test-wrong`, the
  assertions now require only the absence of the Go fallback warning.

## Residual Risks

- Deferred medium findings `f-de18b832064f`, `f-40a106b8c693`, `f-d17a9d7b82e5` and low `f-df57836e4436`: tracked as
  follow-ups for the intent gate-test-scan-each; none locks a name that `go test` would not report except through the
  pre-existing static scan.
- The default go profile `test_selected` contains `-race`; in an environment without cgo the run fails and every
  dynamic file falls back to the scan with a warning (fail-safe).
- The scan fallback keeps names of the static scanner such as `TestX/case_` for prefixed names (scanner unchanged,
  outside the owned paths); `unresolved_titles` signals them.

## Manual Criteria

None.

## Delegated Decisions

Approved by Egor Morozov under the delegated full-automation policy (recommended option each time):

1. CP-A (plan) approved.
2. CP-B (tests) approved: red-0-1 21/21 accepted, lock epoch 1.
3. green-0-1 failure on the coverage step under machine load: retried after the load average fell below 10
   (attempt 2 passed); no code change.
4. Round 1 escalation `decision-needed`: one extra round granted; dynamic-call definition decided as "first argument
   not exactly one string literal followed by `,`", with at least two arguments, `*testing.T` test functions only,
   helpers mark all test functions, aborted runs fall back.
5. `f-df57836e4436` deferred.
6. Conflict `c-f9119d01157d` resolved `test-wrong`.
7. Round 2 dispositions: `f-d8a1a56fb10d`, `f-ea2a3a229f29` accepted; `f-de18b832064f`, `f-40a106b8c693`,
   `f-d17a9d7b82e5` deferred.
8. CP-C approved.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt lock-test-names-go-subtests --name report --approved-by <human>`,
    then run `aidlc-gate complete-check --bolt lock-test-names-go-subtests` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs lock-test-names-go-subtests`
2 - **Fix now**: not available (extra round used)
3 - **Accept / defer**: done above
