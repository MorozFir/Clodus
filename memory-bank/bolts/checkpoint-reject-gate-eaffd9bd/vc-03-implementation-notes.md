---
stage: implementation
bolt: checkpoint-reject-gate-eaffd9bd
created: 2026-10-09T13:20:00Z
---

# Implementation Notes - checkpoint-reject

## Files Changed

- `integrations/specsmd/src/gate/loop/commands-lifecycle.ts`: `runCheckpoint` reads `--reject` and `--reason`; new `rejectCheckpoint`.
- `integrations/specsmd/src/gate/loop/gate-cli.ts`: options `--reject` (boolean) and `--reason` (string) of `checkpoint`.
- `integrations/specsmd/src/gate/loop/phases.ts`: transition `locking -> test-authoring` owned by `checkpoint`.

## Decisions

- `--reason` is required with `--reject`, blank values exit 2; `--reason` without `--reject` exits 2.
- Phase check (`requirePhase`) runs before the reject branch, so a wrong phase names the required phase and changes nothing.
- CP-B reject: lock archived to `verification/gates/test-lock-rejected-<round>-<n>.json`, `<n>` = highest existing archive number of the round + 1, so an existing archive is never overwritten; `lock_epoch` 0, `lock_pending` false.
- Round 1 fix, decision 1: a CP-B reject consumes the red attempt behind the rejected lock. `attempts["red-<round>"]` is set to the larger of its value and the highest `red-<round>-<n>.json` number in `verification/gates/`; the next red gets that number + 1, no red report is overwritten, and `max_red_attempts` counts the consumed attempt.
- Round 1 fix, decision 2: CP-B reject in phase `locking` with `lock_pending` true (no `test-lock.json`) skips the archive and succeeds.
- Round 1 fix, decision 4 (f-944c2c6e3b54): the lock is archived first, then the state is saved; if the save throws, the archive is renamed back to `test-lock.json` and the error is rethrown, so state and lock stay consistent.
- Round 1 fix, decision 5 (f-07452ae6216c): the boolean `reject` in `runCheckpoint` is renamed `isReject`.
- New helper `highestNumbered` in `commands-lifecycle.ts` returns the highest `<prefix>N.json` number in a directory.
- All rejects append one history entry `checkpoint-rejected` through `moveTo` (`from` equals `to` for CP-A and CP-C), detail `<name> rejected by <approver>: <reason>`. No schema change, no new dependency.

## Deviations From The Plan

none

## Conflicts Raised

- `c-9a0638479b9f`: tests `reject-tests-checkpoint AC-3` and `record-checkpoint-rejection AC-4` assumed the red after a CP-B reject reuses an attempt number; resolved as test-wrong, tests amended (lock epoch 4).
- `c-99710929cc2c`: test `record-checkpoint-rejection AC-4` compares reports of two separate fixture repositories; `base_commit` is a git hash that depends on the wall-clock second of the fixture commit, so the test fails intermittently whatever the implementation does.
