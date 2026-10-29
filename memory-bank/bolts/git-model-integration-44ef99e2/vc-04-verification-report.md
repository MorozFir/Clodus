---
stage: report
bolt: git-model-integration-44ef99e2
created: 2026-10-20T12:40:00Z
---

# Verification Report - git-model

Written from `aidlc-gate report --bolt git-model-integration-44ef99e2 --json`. The finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: git-model-integration-44ef99e2
- **Base commit**: 86e190751b6c0f648c440e350f9501b820452fcb
- **Reviewed tree**: 40d55145d439cc75b5655f42c4b1f47fb473636e (green round 2, attempt 2)
- **Rounds**: 3 (extra rounds granted: 2; `max_rounds` 3, `max_extra_rounds` 1 -> 2 by `aidlc-gate budget`, effective 5)
- **Last decision**: done (`clean`)
- **Findings**: 0 OPEN, 9 FIXED, 1 REFUTED, 9 ACCEPTED (19 total: 0 critical, 0 high, 4 medium, 15 low)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 15 | 2 | escalate | decision-needed |
| 2 | ok | ok | ok | 4 (8 fixed) | 0 | done | clean |
| 3 | ok | ok | ok | 0 (1 fixed) | 0 | done | clean |

Round 1 escalated on two findings that needed a decision; after the dispositions the extra round 1 fixed the two
load-bearing and six selected findings. Round 2 decided `done`; at the Stage 5 disposition the confirmed medium
`f-41f33fe8220b` was fixed in extra round 2 (budget raised by one extra round) and round 3 decided `done` again.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 97 planned tests: assertion 77, not-implemented 20 | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass; reviewed tree 17aa024, lock epoch 2 | `verification/gates/green-0-1.json` |
| red | 1 | 1 | 3 | fail; "finding f-a6ceac78dc14 is not an OPEN finding of the ledger" (decision test linked to an accepted finding) | `verification/gates/red-1-1.json` |
| red | 1 | 2 | 0 | pass; 18 finding tests, class assertion | `verification/gates/red-1-2.json` |
| green | 1 | 1 | 0 | pass; reviewed tree 250032f, lock epoch 3 | `verification/gates/green-1-1.json` |
| red | 2 | 1 | 3 | fail; `integration-signature.test.ts` integrationOf test classified `panic` (`.resolves` rejection) | `verification/gates/red-2-1.json` |
| red | 2 | 2 | 0 | pass; 2 finding tests, class assertion | `verification/gates/red-2-2.json` |
| green | 2 | 1 | 3 | fail; step `test`: `src/models/cli/discover.test.ts` property test (not touched by this bolt; passed alone, run at load ~20) | `verification/gates/green-2-1.json` |
| green | 2 | 2 | 0 | pass; reviewed tree 40d5514, lock epoch 4 | `verification/gates/green-2-2.json` |

- Changed-line coverage: 0.9182 at the last green (0.9392 and 0.9181 before; threshold 0.8); changed-branch coverage:
  not reported by the gate
- Stability runs: 3 over 117 tests, unreported 0, flaky tests: none in the bolt's tests; the one unrelated failure is
  `discover.test.ts` above
- Mutation (advisory): not configured, not run
- Gate signals (green 2-2): `catch-all-handler` in three integrate test files and `special-casing` literals matched
  between `src/git/cli.ts` and gate tests; informational, reviewed by the verifiers without findings

## Findings by Status

### OPEN

None.

### FIXED

- `f-04cb6f4c050e` medium: sync misses an active loop when the bolt worktree directory is gone but registered; 1 repro
  test; round 2
- `f-e3cd6f6a1f75` medium: verify-loop scan skips bolt records it cannot read or parse (fail open); 2 repro tests;
  round 2
- `f-41f33fe8220b` medium: history walk refuses every lookup when `log.showSignature` prints gpg lines; 2 repro tests;
  round 3
- `f-0b59373b9995` low: bolt-merge guard allows `git merge` whose option value is `--abort`; 6 repro tests (incl. the
  property test); round 2
- `f-3e78bdd288e6` low: active verify-loop guard of sync and integrate skips unparsable `bolt.md`; 2 repro tests;
  round 2
- `f-476c9280d206` low: `--continue` checks only the first `MERGE_HEAD` of an octopus merge; 1 repro test; round 2
- `f-6ae7d315ebb4` low: history parser splits on RS/US bytes that commit subjects may contain; 3 repro tests; round 2
- `f-78b728db55a6` low: registered worktree with a deleted directory suppresses the branch-tip state read; 1 repro
  test; round 2
- `f-cdff0a52bd65` low: `git merge` without `--no-log` lets `merge.log` append text after the trailers; 2 repro tests;
  round 2

### REFUTED

- `f-b424300c418c`: history walk on a shallow clone reports integrated bolts as not integrated; refuted as not
  required by the spec.

### ACCEPTED

All approved by Egor Morozov (through the coordinator, autonomy level `autonomous`).

- `f-11e061bfe38e` low, deferred: id check reads the intent id out of an old-form work branch name; follow-up
  `git-model-migration-44ef99e2` removes old-form work branches and the old-form matcher of `ids/check.ts` (CP3
  decision 12 keeps old forms until then)
- `f-a6ceac78dc14` low, accepted: decision "`integrate --continue` refuses in `bolt_integration: pr` mode with exit 3",
  implemented and tested in round 2 (`integrate-merge-findings.test.ts`, test not linked as a repro because the finding
  is closed)
- `f-01b343c2a7a4` medium, `f-2c04d7a3c7ad` low, `f-ab9721a5bb38` low, accepted: test gaps closed by the epoch-3 tests
  (property test in `git-rules-bolt-merge-findings.test.ts`, "no merge is in progress" reason test,
  `history-walk-failure.test.ts`)
- `f-64e97abe6bbf` low, accepted: sync checks verify loops before the fetch and merges after it; narrow window, sync is
  run manually on the topic worktree
- `f-1b791c22b805` low, `f-a14bd50653ee` low, deferred: the fail-closed scan does not cover unparsable records of
  bolts of legacy unhashed intents; follow-up `git-model-migration-44ef99e2` migrates legacy intents and records
- `f-d8ec12211553` low, deferred: full-history `git log` output can exceed the 64 MiB exec limit; follow-up "bound the
  history walk with trailer/subject filters and refuse on oversize"

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 508 files | CP-B Egor Morozov |
| 2 | amendment | conflict `c-fa505e3037e1` (test-wrong: AC-5 removal expectation) | `integrate-single-merge.test.ts` | Egor Morozov |
| 3 | extension | f-04cb6f4c050e, f-0b59373b9995, f-3e78bdd288e6, f-476c9280d206, f-6ae7d315ebb4, f-78b728db55a6, f-cdff0a52bd65, f-e3cd6f6a1f75 | 5 new test files | gate (red 1-2) |
| 4 | extension | f-41f33fe8220b | `integration-signature.test.ts` | gate (red 2-2) |

Before epoch 1 the loop was re-initialised (`abort` + `init --reinit`, approved) because `verification.stub_files` was
missing from the init snapshot; base commit and plan were unchanged and CP-A was re-recorded.

## Residual Risks

- Sync race (`f-64e97abe6bbf`): a verify loop started between the loop check and the merge of `sync` is not seen;
  accepted because sync is a manual topic operation and the window is the fetch duration.
- Legacy intents (`f-1b791c22b805`, `f-a14bd50653ee`): an unparsable bolt record of an unhashed intent is skipped by the
  fail-closed scan of `sync`/`integrate`; tracked by `git-model-migration-44ef99e2`.
- Old-form matcher (`f-11e061bfe38e`): `id check` still slices the intent id from old-form work branch names; removed
  with the old forms in `git-model-migration-44ef99e2`.
- History size (`f-d8ec12211553`): a history above 64 MiB of formatted log output fails with an exec error instead of a
  refusal; follow-up recorded.
- Revert of an integration merge keeps the bolt `integrated` (ancestry only), documented limitation of
  `integration-state-from-git#EC-2`.
- The signature repro test needs `ssh-keygen` and git 2.34 or later on the test host.

## Manual Criteria

None; every criterion is covered by automated tests.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt git-model-integration-44ef99e2 --name report --approved-by <human>`,
    then run `aidlc-gate complete-check --bolt git-model-integration-44ef99e2`; `bolt-complete.cjs` is run by the
    coordinator
2 - **Fix now**: grant one extra round with `aidlc-gate resume --bolt git-model-integration-44ef99e2 --extra-round --approved-by <human>`
    (after `aidlc-gate budget`, no extra round is left)
3 - **Accept**: `aidlc-gate finding accept --bolt git-model-integration-44ef99e2 --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt git-model-integration-44ef99e2 --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
