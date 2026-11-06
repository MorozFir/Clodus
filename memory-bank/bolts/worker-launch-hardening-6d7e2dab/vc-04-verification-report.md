---
stage: report
bolt: worker-launch-hardening-6d7e2dab
created: 2026-11-07T00:00:00Z
---

# Verification Report - worker-launch

Source: `aidlc-gate report --bolt worker-launch-hardening-6d7e2dab --json` (phase `reporting`, round 1).

## Summary

- Review: one round, decision `done` (reason `single-round`); roles security, functional, edge-case all `ok`.
- Green gate passed on attempt 2: changed lines 0.9151, changed branches 22/25 = 0.88, reviewed tree `8a922fa05fdad6c43194a021d32354bd4a73d632`.
- Findings: 11 total, all OPEN; severities: medium 2, low 7, info 2; none critical or high after tally.
- Open load-bearing: `f-5a73a638896b` (category `ac-not-met`). Needs decision: `f-05fd116df5fb`, `f-5a73a638896b`. Needs disposition: `f-c3112bb97bed`.
- No conflicts, no escalations, no fix pass used (0 of 1).

## Rounds

| Round | security | functional | edge-case | Decision | Reasons | Load-bearing open |
|-------|----------|------------|-----------|----------|---------|-------------------|
| 1 | ok | ok | ok | done | single-round | 1 |

## Gate Results

| Gate | Attempt | Result | Exit | Notes |
|------|---------|--------|------|-------|
| red | 1 | fail | 3 | the two `launcher-tests-umask` tests passed before the change; criteria then recorded manual |
| red | 2 | pass | 0 | |
| green | 1 | fail | 3 | changed branches 28/39 = 0.7179 < 0.75; changed lines 0.8042 |
| green | 2 | pass | 0 | changed lines 0.9151, lock epoch 1, tree 8a922fa0 |

## Findings by Status

### OPEN

Triage (tally): confirmed unless noted.

- `f-5a73a638896b` medium (reported high, lowered by tally), `ac-not-met`, `readiness-timeout-reported#AC-1`: `runOrcaLaunch` has no production caller; the coordinator still runs the launch arrays by hand. Needs decision (wiring entry point). Implementation notes lines 74-76 record the choice not to wire.
- `f-c3112bb97bed` medium, unverified, `readiness-timeout-reported#AC-1`: `launch.wait` has no `--json` while `waitReady` requires JSON. Depends on Orca output behavior; needs disposition.
- `f-4695f352ccc7` low: every wait failure reported as a 300000 ms timeout, Orca error text dropped.
- `f-f2b17cc5172e` low: a created terminal is left unnamed when `prepare` prints no usable handle.
- `f-b4ec9ea2973a` low and `f-21a0bf9dc40e` low (same cause): `aidlc-gate complete-check` hint (`gate/loop/commands-output.ts:117`) and bolt-type stage 5 name the relative completion command the profile now denies.
- `f-798aef6c3aa0` low: completion command is not quoted; a coordinator root with a space cannot complete.
- `f-05fd116df5fb` low, needs decision: gate children lose `AIDLC_ROLE`; story AC-1 asks for exactly this, the alternative is a fixed non-coordinator value.
- `f-a269a396517c` low: implementation notes described the skill patch as unrecorded and green as failed. Corrected in the notes after the round.
- `f-59c718cc60aa` info: the root completion script still runs the worktree `aidlc-git` launcher.
- `f-077d590f2583` info: the two umask criteria are marked manual in the traceability although criterion-tagged tests exist.

### FIXED

none

### REFUTED

none

### ACCEPTED

none

### Pre-existing

none

## Test Lock Epochs and Amendments

Epoch 1, 652 files, amendments: none.

## Residual Risks

See the open findings above. Behavioral risks: no production path runs `runOrcaLaunch`; the relative completion command is still printed by `complete-check` and stage 5 of the bolt type.

## Manual Criteria

- `launcher-tests-umask#AC-1`: test-only change; the tests stay in `launchers.test.ts` and `launcher.test.ts` and run in the green full-suite run (worktree launchers are 0o775, so the run proves the umask case).
- `launcher-tests-umask#AC-2`: test-only change; the `0o644` and `0o664` negative case stays in `launchers.test.ts` and runs in the green run.

## CP-C Options

1. Approve with all findings settled as accepted or deferred (follow-up text per finding).
2. Fix pass (one allowed) for `f-5a73a638896b` (load-bearing `ac-not-met`): wire the runner into the launch path.
3. Decide `f-05fd116df5fb` (remove versus replace `AIDLC_ROLE`) and `f-c3112bb97bed` (add `--json` to the wait).
Recorded by recommendation: CP-A (plan), CP-B (tests), gate resumes none, conflicts none.
