---
stage: report
bolt: lock-test-names-runner-list
created: 2026-10-10T21:10:00Z
---

# Verification Report - lock-test-names

Written from `aidlc-gate report --bolt lock-test-names-runner-list --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: lock-test-names-runner-list
- **Base commit**: 5060ef07f0be24928f8f4c46f9695d74cb48c4d7
- **Reviewed tree**: a1d1097e52872cfefb48b15c21da5e610283f324 (green-1-1)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 4 FIXED, 2 REFUTED, 7 ACCEPTED (13 total; medium 3, low 10)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 9 | 0 | escalate | decision-needed |
| 2 | ok | ok | ok | 4 new (advisory) | 0 | done | clean |

Round 1 escalation was resolved by Egor Morozov: f-4a06f5de2467 and f-e4234643ed2a deferred, one extra round granted.
Round 2 ingest marked f-b40dc8495997, f-c73b89d4a16b, f-ebebc5343cd6 and f-fba4a432ed24 as fixed; no oscillation, no
failed roles. Round 2 verifiers ran sequentially (security, functional, edge-case) because of memory limits.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass (planned) | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; test step (`test/e2e/oscillation.test.ts::scenario oscillation > a FIXED fingerprint reappears: ingest exits 6 and decide escalates with oscillation`), lock epoch 8 | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail; coverage step, lock epoch 8 | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 0 | pass; lock epoch 9, tree af1ea2b93834cc702c0d78aac6a765574433be91, changed-line coverage 0.9668 | `verification/gates/green-0-3.json` |
| red | 1 | 1 | 0 | pass (findings) | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass; lock epoch 10, tree a1d1097e52872cfefb48b15c21da5e610283f324 | `verification/gates/green-1-1.json` |

The green attempt counter restarts after `resume`; earlier overwritten attempts are listed in
`vc-03-implementation-notes.md` (Green Attempt Evidence).

- Changed-line coverage: 0.9664 (345/357, threshold 0.8); changed-branch coverage: 0.9237 (121/131, threshold 0.75)
- Stability runs: 3 (107 tests), flaky tests: none
- Mutation (advisory): not run (`mutation` step skipped, reason "not configured")

## Findings by Status

### OPEN

None. The five OPEN low findings of round 2 were settled at CP-C (see ACCEPTED).

### FIXED

- f-b40dc8495997 (low) - fallback warning drops the list command output that names the cause; repro tests
  `list-tests.test.ts::listTestNames fallback reason with the command output > ...` (3 tests); fixed in round 2
- f-c73b89d4a16b (low) - unresolved-title count skips .each calls without a literal title or call table; repro tests
  `test-scan-each.test.ts::static scan of tagged-template each-calls > ...` (2) and
  `::static scan of each-calls with a non-literal title > counts an identifier title of describe.each and a call-expression title of test.for`;
  fixed in round 2
- f-ebebc5343cd6 (low) - tagged-template .each calls are neither named nor counted as unresolved; repro tests
  `test-scan-each.test.ts::static scan of tagged-template each-calls > ...` (2); fixed in round 2
- f-fba4a432ed24 (low) - non-literal title of an .each call is skipped without counting it; repro test
  `test-scan-each.test.ts::static scan of each-calls with a non-literal title > counts an identifier title of it.each as unresolved`;
  fixed in round 2

### REFUTED

- f-9b9694b86491 (medium) - runner names of a byte-identical test file are not compared; refuted: the unchanged-hash
  rule is prescribed by FR-5 and the approved requirement change in `vc-01-plan.md`
- f-e9cf5ef82890 (medium) - one test file that fails to load drops runner names for every file; refuted: vitest ends
  the whole listing without output, and `lock-names-source-fallback#AC-1` requires the scan fallback with a warning

### ACCEPTED

- f-4a06f5de2467 (medium) - deferred; rationale: fallback with skipped name comparison is required by
  additive-check-name-source EC-1; follow-up: lock-test-names-unreported-signal, fail closed or surface a runner->scan
  transition on a changed locked file; approved by Egor Morozov
- f-e4234643ed2a (low) - deferred; rationale: both epochs of one bolt normally lock in the same environment; follow-up:
  lock-test-names-unreported-signal, skip-aware runner->runner name comparison (skipIf/runIf); approved by Egor Morozov
- f-9ac2ad8883e7 (low) - accepted at CP-C; rationale: vc-03 notes updated to the current test ordering and count in
  commit 13d1d7e; approved by Egor Morozov
- f-a700e15d9fae (low) - accepted at CP-C; rationale: vc-03 Summary and Green Gate sections updated to green-1-1 and 53
  tests in commit 13d1d7e; approved by Egor Morozov
- f-295197454861, f-9fb43464e3be (low) - deferred at CP-C; describe.each with a non-literal title drops its suite level
  in scan names; follow-up: lock-test-names-unreported-signal; approved by Egor Morozov
- f-b2ff9320ab87 (low) - deferred at CP-C; multi-line fallback reason breaks the one-line warning output; follow-up:
  lock-test-names-unreported-signal; approved by Egor Morozov

All deferred findings are listed under "Carried Findings" in `memory-bank/bolts/lock-test-names-unreported-signal/bolt.md`.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | lock of the test globs | CP-B Egor Morozov |
| 2 | amendment | c-cce965a777ba | `src/gate/tests/test-scan.test.ts` | Egor Morozov |
| 3 | amendment | c-27348fa76146 | `src/gate/tests/lock.test.ts` | Egor Morozov |
| 4 | amendment | c-2965e13733d9 | `src/gate/tests/lock-names.test.ts` | Egor Morozov |
| 5 | amendment | c-07220bcadf36 | `src/gate/loop/lock-command-names.test.ts` | Egor Morozov |
| 6 | amendment | c-889e84e26de8 | `src/gate/tests/select.test.ts` | Egor Morozov |
| 7 | amendment | c-ec60110e0635 | `src/gate/tests/select.test.ts` | Egor Morozov |
| 8 | amendment | c-68ffee7eea30 | `src/gate/tests/select.test.ts` | Egor Morozov |
| 9 | amendment | c-b3ddab751f7f | `test/e2e/oscillation.test.ts` | Egor Morozov |
| 10 | extension | f-b40dc8495997, f-c73b89d4a16b, f-ebebc5343cd6, f-fba4a432ed24 | `src/gate/tests/list-tests.test.ts`, `src/gate/tests/test-scan-each.test.ts` | gate |

Current lock: epoch 10, 176 files. All eight conflicts are resolved as `test-wrong`.

## Residual Risks

- A failing list command after a runner-sourced epoch skips the name comparison (f-4a06f5de2467); tracked in bolt
  lock-test-names-unreported-signal.
- Runner names omit skipped tests (f-e4234643ed2a); tracked in bolt lock-test-names-unreported-signal.
- The static scan drops the suite level of a describe.each with a non-literal title (f-295197454861,
  f-9fb43464e3be, deferred to lock-test-names-unreported-signal); affects only scan-sourced names of such suites, the title is already counted in
  `unresolved_titles`.
- A multi-line fallback reason prints continuation lines without the `warning:` prefix (f-b2ff9320ab87, deferred to
  lock-test-names-unreported-signal); display only,
  the `warnings` array of the JSON result is complete.

## Manual Criteria

None.

## CP-C Decision

Approved by Egor Morozov (option 1 after options 3 and 4 for the five round 2 findings).

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt lock-test-names-runner-list --name report --approved-by <human>`,
    then run `aidlc-gate complete-check --bolt lock-test-names-runner-list` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs lock-test-names-runner-list`
2 - **Fix now**: no extra round is left (`loop.max_extra_rounds` 1 used)
3 - **Accept**: `aidlc-gate finding accept --bolt lock-test-names-runner-list --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt lock-test-names-runner-list --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
