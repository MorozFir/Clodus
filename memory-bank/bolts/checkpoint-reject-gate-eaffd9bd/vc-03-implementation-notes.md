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
- CP-B reject: lock archived to `verification/gates/test-lock-rejected-<round>-<n>.json`, `<n>` = number of existing archives of the round + 1; `lock_epoch` 0, `lock_pending` false; attempt counters untouched.
- All rejects append one history entry `checkpoint-rejected` through `moveTo` (`from` equals `to` for CP-A and CP-C), detail `<name> rejected by <approver>: <reason>`. No schema change, no new dependency.

## Deviations From The Plan

none

## Conflicts Raised

- `c-99710929cc2c`: test `record-checkpoint-rejection AC-4` compares reports of two separate fixture repositories; `base_commit` is a git hash that depends on the wall-clock second of the fixture commit, so the test fails intermittently whatever the implementation does.
