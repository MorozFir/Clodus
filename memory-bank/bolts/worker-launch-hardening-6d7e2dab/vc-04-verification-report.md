---
stage: report
bolt: worker-launch-hardening-6d7e2dab
created: 2026-11-07T13:45:17Z
---

# Verification Report - worker-launch

Source: `aidlc-gate report --bolt worker-launch-hardening-6d7e2dab --json`, phase `reporting`, round 1.
The coordinator recorded all dispositions and CP-C approval by Egor Morozov at 2026-11-07T13:49:46Z.

## Summary

- One review round: security, functional and edge-case roles `ok`; decision `done`, reason `single-round`.
- One authorized fix pass selected `f-5a73a638896b`. Green attempt 2 returned exit 0 and marked it `FIXED`.
- Reviewed tree: `7b472e5f2ecead8131485e993d85c8d492796623`; test lock epoch 3, 653 files.
- Changed lines: 190/199 = 0.9548 (threshold 0.8). Changed branches: 46/52 = 0.8846 (threshold 0.75).
- Build, typecheck, lint, full tests, stability and test-lock checks passed. Failing tests, flaky tests and problems: none.
- Findings: 11 total; FIXED 1, OPEN 0, REFUTED 0, ACCEPTED 10 (five accepted, five deferred).
- Open load-bearing, `needs_decision` and `needs_disposition`: none. Report checkpoint approved by Egor Morozov.

## Behavior and Evidence

`aidlc-run launch <bolt> --json` executes a prepared two-step Orca run through `runOrcaLaunch`, requests JSON
readiness output, substitutes the created terminal handle and sends the task only after readiness. It records
the actual dispatch id without creating a new worktree or resume entry. The construction skill uses this command.
The coordinator recorded the corresponding vendored patch and verified all patches with drift 0.

Five original repro tests failed before implementation with assertion failures (unknown public command, exit 2).
They now prove success, three readiness failures and text output. Thirteen additive amendment tests cover worker
refusal, unsuitable runs, duplicate dispatch, absent preparation/worktrees and unusable dispatch output. All 18
public command tests pass. No real Orca terminal is launched by these tests.

## Gate Results

| Gate | Round | Attempt | Exit | Result |
|---|---|---|---|---|
| red | 0 | 1 | 3 | umask test-only cases already passed |
| red | 0 | 2 | 0 | planned tests accepted |
| green | 0 | 1 | 3 | branch coverage 0.7179 below 0.75 |
| green | 0 | 2 | 0 | original implementation accepted |
| red | 1 | 1 | 0 | five finding-linked assertion failures accepted |
| green | 1 | 1 | 3 | branch coverage 29/42 = 0.6905 below 0.75; all tests passed |
| green | 1 | 2 | 0 | branch coverage 46/52 = 0.8846; line coverage 190/199 = 0.9548 |

No new review round ran after the fix pass. Original evidence remains in `verification/gates/`.

## Findings by Status

### FIXED

- `f-5a73a638896b`: public launch path now invokes the readiness runner; the gate settled the selected finding.

### ACCEPTED / Deferred

- `f-c3112bb97bed` medium, unverified: JSON wait contract. The implementation adds `--json`, and the public success
  regression requires it; the coordinator accepted the corrected contract evidence without marking it gate-FIXED.
- `f-05fd116df5fb` low: test child environment intentionally removes the worker marker as required by the story.
- `f-59c718cc60aa` info: the trusted root completion script still invokes the worktree launcher.
- `f-077d590f2583` info: two umask criteria remain marked manual despite executable tests.
- `f-a269a396517c` low: stale implementation notes; current notes now record the patch and passing green evidence.
- `f-b4ec9ea2973a` and `f-21a0bf9dc40e` low: relative completion hints in the gate/type remain follow-up work.
- `f-798aef6c3aa0` low: completion paths with spaces require quoting support.
- `f-4695f352ccc7` low: generic readiness failures use timeout wording and omit the Orca error detail.
- `f-f2b17cc5172e` low: an unusable terminal-create response can leave a terminal without a usable handle.

### OPEN / REFUTED

None. All ten dispositions below are recorded in the gate ledger by the coordinator.

## Test Lock Epochs and Procedural Amendment

- Epoch 1: original locked tests, 652 files.
- Epoch 2: finding-linked extension for `f-5a73a638896b`, 653 files; commit `4c1deb25`.
- Epoch 3: amendment for conflict `c-db4b40613cff`, 653 files; existing tests preserved, 13 tests added.
  The coordinator resolved the incomplete boundary test set as `test-wrong` by recommendation on 2026-11-07.
- Commit `9647e777` contains the amendment and implementation, including the vendored skill patch; the commit
  tool collected all changed owned paths. Implementation evidence is committed as `f3533ad4`.

## Residual Risks and Follow-ups

Accepted: `f-05fd116df5fb`, `f-59c718cc60aa`, `f-077d590f2583`, `f-a269a396517c` with their recorded evidence.
Accepted: `f-c3112bb97bed` with the public JSON regression and technical correction, without relabeling it
as gate-FIXED or changing its historical unverified classification.

Deferred to mandatory bolt `harness-followups-hardening-6d7e2dab`, whose story is
`memory-bank/intents/harness-guards-6d7e2dab/units/harness-followups/stories/deferred-harness-findings.md`.
The coordinator created these records in topic commit `2f37e65f`; remaining planned bolts wait for the follow-up:

- `f-b4ec9ea2973a`, `f-21a0bf9dc40e`: align gate and bolt-type completion hints with the absolute allowed command.
- `f-798aef6c3aa0`: quote completion paths consistently in permissions, instructions and invocation tests.
- `f-4695f352ccc7`: distinguish readiness timeouts from command failures and preserve useful Orca diagnostics.
- `f-f2b17cc5172e`: expose or reconcile a terminal created without a usable returned handle.

The public command checks previously recorded dispatch state, but adds no cross-process claim spanning terminal
creation and dispatch. A task sent without usable dispatch output requires inspection before retrying; its failure
message names the terminal. These limitations do not change the scope or dispositions of the review ledger.

## Manual Criteria

`launcher-tests-umask#AC-1` and `launcher-tests-umask#AC-2` retain the original manual traceability classification.
Their executable positive/negative tests remain in the locked files and pass in the full green run.

## CP-C Decision

All ten findings were settled and the report checkpoint approved through supported gate commands.
Next: complete-check and the absolute coordinator completion script, then the completion commit.

CP-A, CP-B and the test-wrong conflict resolution were recorded by recommendation; the fix pass was approved by
Egor Morozov. CP-C was recorded by the coordinator under the human approval; integration remains coordinator-only.

## Execution Provenance

The remaining test-author and implementer contexts used the developer-authorized Codex continuation. Exact runtime
model and effort were unavailable in those contexts; historical definition/frozen assignments and prior usage remain
unchanged. This provenance is separate from historical model selections.
