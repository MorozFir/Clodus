---
stage: report
bolt: checkpoint-reject-gate-eaffd9bd
created: 2026-10-09T21:05:38Z
---

# Verification Report - checkpoint-reject

Written from `aidlc-gate report --bolt checkpoint-reject-gate-eaffd9bd --json`. The detailed finding list is in `review-findings.md`.

## Summary

- **Bolt**: checkpoint-reject-gate-eaffd9bd
- **Base commit**: 7971e9b87da675d204e55c0014487054ac5345be
- **Reviewed tree**: 045b705d37a0304d3e1960b1fdfa19fc744d1bf3 (green round 1, attempt 1)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 4 FIXED, 0 REFUTED, 5 ACCEPTED (2 accepted, 3 deferred) after CP-C

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 6 (3 medium, 2 low, 1 info) | 0 | escalate | decision-needed |
| 2 | ok | ok | ok | 3 new (2 low, 1 info, advisory); 6 previous reported resolved by security and functional | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 13 planned tests, all `assertion` | `verification/gates/red-0-1.json` |
| green | 0 | 1 (first run) | 3 | fail; test step timed out at the fixed 120 s | replaced, see Residual Risks; committed in af31ebd |
| green | 0 | 2 | 3 | fail; test step timed out at the fixed 120 s | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 3 | fail; vitest from the root collected fixtures under `memory-bank/` | `verification/gates/green-0-3.json` |
| green | 0 | 1 (after resume) | 0 | pass | `verification/gates/green-0-1.json` |
| red | 1 | 1 (`--findings`) | 0 | pass; 5 repro tests, all `assertion` | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.8989 (80/89, threshold 0.8); changed-branch coverage: 0.8182 (18/22, threshold 0.75)
- Stability runs: 3, flaky tests: none
- Mutation (off): not configured
- Green attempts after the first resume ran with the gate built from `fix/gate-checkpoint-reject` (configurable command
  timeout, bolt `checkpoint-reject-command-timeout-eaffd9bd`) and `AIDLC_GATE_COMMAND_TIMEOUT_MS=600000`; the root
  `vitest.config.ts` (bolt `checkpoint-reject-vitest-root-eaffd9bd`) was cherry-picked into this branch.

## Findings by Status

### OPEN

At the start of CP-C (all dispositioned, see ACCEPTED):

- f-07452ae6216c (info): Boolean `reject` lacks the is/has/can prefix. The variable was renamed to `isReject` in
  3166d04; the ledger keeps it OPEN because no repro test exists.
- f-944c2c6e3b54 (low): Lock archived before state is saved. 3166d04 restores the lock when the state save fails; no
  public-command repro (reason in `vc-02-test-plan.md`).
- f-141ab642e1ed (low, advisory, round 2): the escalation summary counts the consumed passing red as a failure.
- f-a9b11f6ad75e (info, advisory, round 2): CP-B reject with a missing lock file (lock_pending false) fails with a raw
  ENOENT (exit 1).
- f-aba0d8709fa8 (low, advisory, round 2): when the rollback rename also fails, its error hides the save error.

### FIXED

- f-d5fc745a05d8 (medium): red after a CP-B reject reused the attempt number and overwrote a red report. Repro test
  epoch 3; fixed in round 1.
- f-7838512ca49c (medium): AC-3 attempt counting after a reject. Two repro tests epoch 3; fixed in round 1.
- f-4838a64ecacb (low): CP-B reject before lock crashed with ENOENT. Repro test epoch 3; fixed in round 1.
- f-8becec9cade3 (low): archive number could overwrite an existing archive. Repro test epoch 3; fixed in round 1.

### REFUTED

None.

### ACCEPTED

Recorded at CP-C, approved by Egor Morozov:

- f-07452ae6216c (info), accepted: resolved, the boolean was renamed to `isReject` in 3166d04.
- f-944c2c6e3b54 (low), accepted: rollback of the archived lock on a failed state save implemented in 3166d04; not
  reproducible through the public command.
- f-141ab642e1ed (low), f-a9b11f6ad75e (info), f-aba0d8709fa8 (low), deferred: follow-up "gate follow-up: escalation
  wording after a consumed red, condition error for a missing lock file, chained errors on a failed rollback, green
  report overwrite after resume".

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 169 files | CP-B Egor Morozov |
| 2 | amendment | c-99710929cc2c (test-wrong) | `src/gate/loop/commands-checkpoint-reject.test.ts` | Egor Morozov |
| 3 | extension | f-4838a64ecacb, f-7838512ca49c, f-8becec9cade3, f-d5fc745a05d8 | `src/gate/loop/commands-checkpoint-reject-findings.test.ts` | gate |
| 4 | amendment | c-9a0638479b9f (test-wrong) | `src/gate/loop/commands-checkpoint-reject.test.ts` | Egor Morozov |

## Residual Risks

- The five OPEN findings above (low/info); dispositions at CP-C.
- `resume` resets the green attempt counter, so a later green rewrites `gates/green-<round>-<n>.json` of an earlier
  attempt (observed: green-0-1 of the timed-out run was replaced; the original is in commit af31ebd). Same class of
  defect as f-d5fc745a05d8, outside the scope of this bolt.
- Escalations: conflict (13:05), manual (13:36, timeout), green-attempts-exhausted (15:49), decision-needed (20:34),
  conflict (20:48), all resolved by the developer.

## Manual Criteria

- `record-checkpoint-rejection#AC-3`: regression test `commands-checkpoint-reject.test.ts::regression: a state file
  written without rejections still loads and validates` passes in green-1-1.
- `guard-checkpoint-reject#AC-1`, `#AC-2`: regression tests in `src/hook/checkpoint-reject-guard.test.ts` pass in
  green-1-1; functional verifier round 2: needs_human_verification (manual), no finding.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt checkpoint-reject-gate-eaffd9bd --name report --approved-by <human>`, then run
    `aidlc-gate complete-check --bolt checkpoint-reject-gate-eaffd9bd` and `node .specsmd/aidlc/scripts/bolt-complete.cjs checkpoint-reject-gate-eaffd9bd`
2 - **Fix now**: `aidlc-gate resume --bolt checkpoint-reject-gate-eaffd9bd --extra-round --approved-by <human>` (no extra round left:
    max_extra_rounds 1, used 1)
3 - **Accept**: `aidlc-gate finding accept --bolt checkpoint-reject-gate-eaffd9bd --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt checkpoint-reject-gate-eaffd9bd --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
