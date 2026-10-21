---
stage: report
bolt: bolt-execution-scheduler-44ef99e2
---

# Verification Report - bolt-execution (scheduler)

## Summary

- Bolt `bolt-execution-scheduler-44ef99e2`; base commit `0e657d0ef2abbd2588d1533dd3e3da086c3f3c39`; rounds: 4; final decision: done (clean)
- Findings: 37 total; OPEN 2, FIXED 14, REFUTED 2, ACCEPTED 19; severities: high 1, medium 14, low 21, info 1
- Budget: max_rounds 4, extra rounds used 3 of 3 (raised twice by the coordinator, recorded in `budget_history`)
- Test lock: epoch 4, 546 files

## Rounds

| Round | Security | Functional | Edge-case | Load-bearing open | Decision | Reasons |
|---|---|---|---|---|---|---|
| 1 | ok | ok | ok | 0 | done | clean |
| 2 | ok | ok | ok | 0 | escalate | no-progress |
| 3 | ok | ok | ok | 0 | escalate | decision-needed |
| 4 | ok | ok | ok | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|---|---|---|---|---|---|
| red | 0 | 1 | 0 | pass | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; 6 failing test(s) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail; 4 failing test(s) | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 3 | fail; step failure (coverage step) | `verification/gates/green-0-3.json` |
| green | 0 | 4 | 0 | pass | `verification/gates/green-0-4.json` |
| red | 1 | 1 | 0 | pass | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |
| red | 2 | 1 | 3 | fail; 7 failing test(s) | `verification/gates/red-2-1.json` |
| red | 2 | 2 | 0 | pass | `verification/gates/red-2-2.json` |
| green | 2 | 1 | 0 | pass | `verification/gates/green-2-1.json` |
| red | 3 | 1 | 0 | pass | `verification/gates/red-3-1.json` |
| green | 3 | 1 | 3 | fail; step failure (coverage step) | `verification/gates/green-3-1.json` |
| green | 3 | 2 | 0 | pass | `verification/gates/green-3-2.json` |

Failed green attempts: the first three attempts of the initial round failed on load-sensitive tests outside this bolt (hook latency bound, end-to-end scenarios, a launcher file mode caused by umask) and on a coverage step timeout; the coordinator approved a resume with a longer command timeout (`AIDLC_GATE_COMMAND_TIMEOUT_MS=1800000`) and the shared test slots. Fix round 4 had one failed green attempt (one flaky test under load) and passed on the second.

## Findings by Status

See the generated ledger `review-findings.md` (quoted, not restated).

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings | Files |
|---|---|---|---|
| 1 | initial | - | CP-B |
| 2 | extension | f-11032a68b8d1, f-16ce92ee9bae, f-364e909fd077, f-6e776c0e3d47, f-7958eb2fbac3, f-9757cbdc44e8, f-9bf554f392b6, f-9c93b479b927, f-c8bb75cdbbe3 | 5 file(s) |
| 3 | extension | f-466b481e618d, f-4bd07b90e4fb, f-bf199204b733, f-c7cf79d54458 | 3 file(s) |
| 4 | extension | f-07ec77d0bd32, f-dc4b67087288 | 1 file(s) |

## Residual Risks

- {"id": "f-06b9b1471e3d", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "Detached bolt worktree is reported absent and left behind", "location": "integrations/specsmd/src/run/scheduler/cleanup.ts:137"}
- {"id": "f-10b144e856fb", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "Merged branch of a dirty worktree is neither removed nor listed", "location": "integrations/specsmd/src/run/scheduler/cleanup.ts:158"}
- {"id": "f-164ab7c7d55a", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "cleanup stops Orca workers and removes worktrees named only by run-state.json", "location": "integrations/specsmd/src/run/scheduler/cleanup.ts:110"}
- {"id": "f-2069ab766878", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "Checked-out guard misses a branch under rebase or bisect", "location": "integrations/specsmd/src/run/scheduler/ports.ts:159"}
- {"id": "f-297659f776c7", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "New barrel index.ts outside the package entry point", "location": "integrations/specsmd/src/run/scheduler/index.ts:3"}
- {"id": "f-2c30461dac58", "status": "OPEN", "severity": "low", "kind": "open", "title": "Worker-alive hold lists missing worktrees and branches as kept, not absent", "location": "integrations/specsmd/src/run/scheduler/cleanup.ts:150"}
- {"id": "f-34bbaec6c66f", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "A branchDelete failure other than checked-out aborts cleanup of every bolt", "location": "integrations/specsmd/src/run/scheduler/cleanup.ts:205"}
- {"id": "f-3edfed0c3da1", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "Cleanup docstring and notes still describe git branch -d and unlisted branches", "location": "integrations/specsmd/src/run/scheduler/cleanup.ts:35"}
- {"id": "f-43f0b915bf33", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "Resume hint names the stage from the coordinator tree, not the bolt worktree", "location": "integrations/specsmd/src/run/scheduler/dag.ts:112"}
- {"id": "f-819d59671d8d", "status": "ACCEPTED", "severity": "low", "kind": "deferred", "title": "Run status 'integrated' is allowed but never written", "location": "integrations/specsmd/src/run/scheduler/state.ts:70"}
- {"id": "f-9bf554f392b6", "status": "ACCEPTED", "severity": "medium", "kind": "accepted", "title": "Invariant criteria of next and overlap have no property test", "location": "integrations/specsmd/src/run/scheduler/next.test.ts:102"}
- {"id": "f-9f8ba7b4e8a9", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "Unit-directory exclusion hides overlap with a bolt of another unit", "location": "integrations/specsmd/src/run/scheduler/overlap.ts:249"}
- {"id": "f-a36642273f39", "status": "OPEN", "severity": "low", "kind": "open", "title": "worker-alive hold lists worktrees and branches that no longer exist as kept", "location": "integrations/specsmd/src/run/scheduler/cleanup.ts:150"}
- {"id": "f-a839d35608e9", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "classifyRuns hides a failing git worktree list as empty progress", "location": "integrations/specsmd/src/run/scheduler/state.ts:578"}
- {"id": "f-ae560435b504", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "Cause of a failed worker stop is dropped and reported as worker-alive", "location": "integrations/specsmd/src/run/scheduler/cleanup.ts:131"}
- {"id": "f-b12ac2d71b0d", "status": "ACCEPTED", "severity": "info", "kind": "accepted", "title": "AC-5 names git branch -d; the port re-implements its guards with update-ref", "location": "integrations/specsmd/src/run/scheduler/ports.ts:167"}
- {"id": "f-bd39743b473e", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "Unreadable bolt.md of another intent blocks plan and next of every intent", "location": "integrations/specsmd/src/run/scheduler/dag.ts:83"}
- {"id": "f-cb1c243d40c4", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "Delete is not bound to the tip that was checked for merge", "location": "integrations/specsmd/src/run/scheduler/ports.ts:146"}
- {"id": "f-ced22453b8b4", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "branchDelete reads the tip after the merged check it claims to bind", "location": "integrations/specsmd/src/run/scheduler/ports.ts:141"}
- {"id": "f-ea6af3efda9d", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "Test-run lock is taken over after one hour while the holder still runs", "location": "integrations/specsmd/src/run/scheduler/test-lock.ts:75"}
- {"id": "f-f789b691c64d", "status": "ACCEPTED", "severity": "low", "kind": "accepted", "title": "Cleanup decides on an unlocked state read and can remove a just-resumed worktree", "location": "integrations/specsmd/src/run/scheduler/cleanup.ts:52"}
- Gate wiring deferred to a follow-up: `execution-limits#AC-6` (execution.yaml precedence for max_parallel_refuters in the gate) and `#AC-7` (test-run lock and `--maxWorkers` inside the gate runner); proven at the library level (`resolveRefuters`, `withTestRunLock`).
- Runner-owned: `memory-bank/execution.yaml`, its JSON schema and defaults comment (`execution-limits#AC-1`, `#AC-2`); `.gitignore` rule for `run-state.json` (`loop-state-resume#AC-8`); verify on the integrated result.
- `branchDelete` re-implements the guards of `git branch -d` with `update-ref -d` (accepted deviation, f-b12ac2d71b0d).
- `resumeRun` checks only that the recorded worktree exists; the runner should add the registration check when it calls `resumeRun`.
- Two low findings (f-2c30461dac58, f-a36642273f39), accepted at CP-C: a worktree or branch removed by hand is listed as kept `worker-alive` instead of absent.
- Open question: whether a bolt held as worker-alive may be started again while its worker may still run (admitStart admits a latest-failed run); to be settled with the runner.

## Manual Criteria

- {"ref": "execution-limits#AC-1", "reason": "The JSON schema of memory-bank/execution.yaml (src/schema/execution.schema.json) is owned by bolt-execution-runner-44ef99e2 (seam 2); its presence and keys are checked on the integrated topic branch at CP-C"}
- {"ref": "execution-limits#AC-2", "reason": "The bilingual defaults comment block of the committed memory-bank/execution.yaml is owned by bolt-execution-runner-44ef99e2 (seam 2); checked by reading the file on the integrated topic branch at CP-C"}
- {"ref": "execution-limits#AC-6", "reason": "Gate-side loading (src/gate/tests/config.ts calling resolveRefuters and printing the warning) is deferred to a follow-up (seam 4); the precedence rule is tested at library level, the wiring is a CP-C residual"}
- {"ref": "execution-limits#EC-5", "reason": "Bolt-level max_parallel_refuters override in bolt.md verification: is a gate behaviour that this bolt does not change (seam 4, gate wiring deferred); checked at CP-C against the unchanged gate configuration loader tests"}
- {"ref": "loop-state-resume#AC-8", "reason": ".gitignore is owned by bolt-execution-runner-44ef99e2 (its CP-A D6); checked with git check-ignore memory-bank/intents/<intent>/run-state.json on the integrated topic branch at CP-C"}

## CP-C Options

1 - **Approve**: record the report checkpoint, run `aidlc-gate complete-check`.
2 - **Fix now**: one extra round with `--fix` for chosen findings.
3 - **Accept**: `aidlc-gate finding accept --kind accepted` for f-2c30461dac58 and f-a36642273f39.
4 - **Defer**: `--kind deferred --follow-up <text>`.
