---
stage: report
bolt: lock-test-names-unreported-signal
created: 2026-10-11T14:40:00Z
---

# Verification Report - lock-test-names

Written from `aidlc-gate report --bolt lock-test-names-unreported-signal --json`; the finding list is in
`review-findings.md` (rendered by the gate).

## Summary

- **Bolt**: lock-test-names-unreported-signal
- **Base commit**: 84cfdca83d70323c12487108865217c4bf34d9dc
- **Reviewed tree**: 98169db6fffbb9352b76f044acb887204b8aeabc (green-1-1)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 8 FIXED, 2 REFUTED, 5 ACCEPTED (15 total; medium 6, low 8, info 1)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 9 | 0 | escalate | decision-needed |
| 2 | ok | ok | ok | 6 new (8 previous fixed) | 0 | done | clean |

Round 1 escalation resolved by Egor Morozov (delegated policy): the criterion of carried finding f-e4234643ed2a
requires skipIf/runIf coverage and the exemption is limited to conditionally skipped calls (`carried-f-e4234643ed2a#AC-1`
refined, `#AC-3` added); one extra round granted. Conflict `c-c0530f5d8fec` (test-wrong) amended the fixtures of
`lock-carried.test.ts` in epoch 3. Round 2 escalation (decision-needed, no extra round left) resolved by the
coordinator for Egor Morozov (option 1): the remaining findings deferred to a follow-up bolt before the topic PR.
Verifiers and refuters ran sequentially because of memory limits.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass (planned); 14 of 14 class `assertion` | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; test step, 11 hook/vendor/e2e tests (pass in isolation; load average 43 from a parallel run) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass; lock epoch 1, tree dd53d8958da0b3b44794d4efa08098b094f5518a, changed-line coverage 0.9621 | `verification/gates/green-0-2.json` |
| red | 1 | 1 | 3 | fail; "finding f-2962a53c96cf is not an OPEN finding of the ledger" (refuted entry removed from the test plan) | `verification/gates/red-1-1.json` |
| red | 1 | 2 | 0 | pass (findings); 8 findings linked | `verification/gates/red-1-2.json` |
| green | 1 | 1 | 0 | pass; lock epoch 3, tree 98169db6fffbb9352b76f044acb887204b8aeabc, changed-line coverage 0.916 | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.916 (240/262, threshold 0.8); changed-branch coverage: 0.8776 (86/98, threshold 0.75)
- Stability runs: 3 (24 tests), flaky tests: none, unreported tests: none
- Mutation (advisory): not run (step skipped, reason "not configured")

## Findings by Status

### OPEN

None.

### FIXED

- f-4be7d4ca751d (medium) - scan fallback for runner-omitted names misses skipIf/runIf tests; repro
  `lock-carried-conditional.test.ts::additive check of conditionally skipped runner names > ...` (3),
  `test-scan-conditional-each.test.ts::static scan of conditional skip calls > ...`; fixed in round 2
- f-894b09797380 (medium) - additive lock accepts a locked test made unreachable while its literal stays; repro
  `lock-carried-conditional.test.ts::additive check of runner names moved into dead code > ...`; fixed in round 2
- f-acb392c9069d (low) - skip-aware removal check never applies to skipIf/runIf tests; same repro tests as
  f-4be7d4ca751d; fixed in round 2
- f-5b04e9cf04e8 (low) - skipped locked test reported as not-in-report; repro
  `green-unreported-edge.test.ts::green stability skipped locked tests > ...`; fixed in round 2
- f-730feadafd4a (low) - each-suite without inline callback borrows a later block; repro
  `test-scan-conditional-each.test.ts::static scan of each-suite callback bounds > ...`; fixed in round 2
- f-7f6001277672 (low) - non-literal each-suite name keeps comments and line breaks; repro
  `test-scan-conditional-each.test.ts::static scan of each-suite title normalisation > ...`; fixed in round 2
- f-1ff5c5ba34e6 (low) - unreported-tests problem copies raw ids into a CLI line; repro
  `green-unreported-edge.test.ts::green stability problem text > ...`; fixed in round 2
- f-3f4f0914f0d2 (info) - oneLine keeps terminal control sequences; repro
  `lock-command-control-chars.test.ts::lock command warnings with control characters > ...`; fixed in round 2

### REFUTED

- f-2962a53c96cf (medium) - locked test moved into dead code escapes the removal check; refuted
  (not-required-by-spec) in round 1; the same behaviour was fixed under f-894b09797380
- f-afdd911fd931 (medium) - additive lock accepts a plain test rewritten as `it.skipIf(true)`; refuted
  (not-required-by-spec) in round 2; the same behaviour is tracked as f-5126f70f5e5e

### ACCEPTED

All deferred, approved by Egor Morozov (coordinator decision, option 1, round 2):

- f-5126f70f5e5e (medium) - converting a locked test to `skipIf(true)` disables it without a lock violation;
  rationale: extra rounds exhausted; follow-up: fix before the topic PR to dev in a small follow-up bolt, count
  `.skipIf(`/`.runIf(` as skip markers
- f-b4925ff79b7f (medium) - suite body bounded by paren count truncates on a `)` in a regex literal (scan fallback
  only); follow-up: regex-aware callback bound in `test-scan.ts`
- f-119f64afa7d6 (low) - same root cause as f-b4925ff79b7f
- f-68d382be2b5a (low) - changed file whose only tests are conditionally skipped is refused as runner-to-scan
  (fail-closed, cleared by an amendment); follow-up: keep the runner source for such files
- f-a47582b08ad0 (low) - text warning lines compared with the JSON warnings by count only; follow-up: compare
  message by message

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 182 files (105 runner, 77 scan) | CP-B Egor Morozov |
| 2 | extension | f-1ff5c5ba34e6, f-3f4f0914f0d2, f-4be7d4ca751d, f-5b04e9cf04e8, f-730feadafd4a, f-7f6001277672, f-894b09797380, f-acb392c9069d | 4 new test files, `testdata/lock-test-names/fail-control.mjs` | gate |
| 3 | amendment | c-c0530f5d8fec (test-wrong) | `src/gate/tests/lock-carried.test.ts` | Egor Morozov |

## Residual Risks

- f-5126f70f5e5e: until the follow-up bolt, an extension lock accepts a locked test rewritten as a conditional skip
  (`skipIf`/`runIf`) of a runner-sourced changed file. Tracked by the coordinator as a follow-up bolt before the topic
  PR to dev.
- f-b4925ff79b7f / f-119f64afa7d6: scanned names (fallback only) can lose a suite level when a regex literal with
  `)` appears in a describe body; runner-listed names are unaffected.
- Green attempt 0-1 failed on load-induced e2e timeouts (known follow-up of the intent).

## Manual Criteria

None.

## Delegated Decisions

- CP-A, CP-B: approved by Egor Morozov (delegated policy, recommended option).
- Scope (coordinator, option 1): `types.ts`, `gate-report.ts` changed; five carried findings fixed in this bolt.
- Round 1 decision on f-894b09797380 / f-acb392c9069d and extra round: Egor Morozov (delegated policy).
- Conflict c-c0530f5d8fec resolved as test-wrong: Egor Morozov (delegated policy).
- `classify.ts` change reverted by the orchestrator to keep the approved scope (helper moved into `green.ts`).
- Round 2 dispositions (deferred): coordinator for Egor Morozov, option 1.
- CP-C: approved by Egor Morozov (delegated policy, option 1 "Approve").

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt lock-test-names-unreported-signal --name report --approved-by <human>`,
    then run `aidlc-gate complete-check --bolt lock-test-names-unreported-signal` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs lock-test-names-unreported-signal`
2 - **Fix now**: not available (extra rounds exhausted)
3 - **Accept / defer**: done above
