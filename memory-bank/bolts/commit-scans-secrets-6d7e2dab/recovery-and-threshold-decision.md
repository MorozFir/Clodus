# Recovery and coverage threshold decision

Recorded: 2026-12-09T14:03:19Z.

## Developer decisions

- 2026-12-08: the developer instructed lowering the coverage requirement to 20 percent. Project
  `memory-bank/verification.yaml` now sets `changed_line_coverage` and `changed_branch_coverage` to 0.2 (topic branch,
  uncommitted at the time of this note); root and package `vitest.config.ts` global thresholds are 20 on the topic
  branch.
- 2026-12-09: the developer deferred bolt `harness-followups-coverage-test-extension-6d7e2dab` and chose to unblock this
  bolt directly. The dependency on that bolt was removed from `requires_bolts` of this bolt on the topic branch.

## Snapshot change

`verification/state.json` `config.thresholds` of this loop: `changed_line_coverage` 0.8 -> 0.2,
`changed_branch_coverage` 0.75 -> 0.2, changed by the coordinator because `aidlc-gate` has no supported command that
amends snapshotted thresholds. History event `thresholds-lowered` records it. No attempt counter, lock epoch, locked
test, gate report, stability run count, review or fix budget was changed.

## Recovered worktree

The earlier worktree of this bolt was removed from disk. Its uncommitted implementation, conflict resolutions and green
reports after commit `96ba0f21` (stage test) are not recoverable from the worktree, the branch or unreachable git
objects. The worktree was re-added at its recorded path from `bolt/commit-scans-secrets-6d7e2dab` at `96ba0f21`.

State at recovery: phase `implementing`, lock epoch 1, red attempt 1 passed (`verification/gates/red-0-1.json`), no
green attempt recorded in the committed state. The implement stage has to be carried out again against the locked
tests. A contradiction between a locked test and the stories goes through the supported conflict command, as before.

## Applicable policies

- `memory-bank/policies/test-execution.md` (batch validation, shared test slot, worker limit).
- `memory-bank/intents/harness-guards-6d7e2dab/remaining-work-policy.md` (no separate edge-case worker; English for
  workers; human CP-C preserved). Both live on the topic branch worktree
  `/home/morozfir/orca/workspaces/Clodus/dev`.
- The full suite with coverage takes about 30 minutes; set `AIDLC_GATE_COMMAND_TIMEOUT_MS=3600000` for green runs.
