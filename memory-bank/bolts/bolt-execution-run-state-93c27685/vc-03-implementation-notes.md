---
stage: implement
bolt: bolt-execution-run-state-93c27685
created: 2026-11-03T04:30:00Z
---

# Implementation Notes - bolt-execution (run state)

## Summary

`aidlc-run start` now repeats the scheduler admission on the run state read under the run-state lock and appends the
run in the same critical section. `aidlc-run finish` reuses the run record of its run, integrates under a lock in the
git common dir of the topic worktree, runs `aidlc-git integrate --json`, and changes the run state according to the
outcome. A `pr` result or a non-zero exit leaves the run active with the reason. A merged run is `finished` during the
events commit and `integrated` after it. A refused events commit is a named error and leaves the run `finished`, and a
later completed finish retries it. Known failure classes of `start`, `finish` and `state` (missing worktree, bad record,
lock timeout, git failure) are named in the message together with the path or the command. All locked tests of the
bolt pass.

## Files Changed

- [x] `integrations/specsmd/src/run/scheduler/state.ts` - every content error of `run-state.json` starts with
  `bad record:` and keeps the file, position and key. A timeout of the run-state lock becomes a
  `NamedLockTimeoutError` that names `lock timeout` and the lock directory. `recordRun` also accepts an admission
  callback that gets the state read under the lock and returns the run to append, or throws the refusal. The resume
  refusal for a missing recorded worktree starts with `missing worktree:`.
- [x] `integrations/specsmd/src/run/scheduler/errors.ts` - new `NamedLockTimeoutError` (code `lock-timeout`, exit 1),
  which names the lock, its directory, the holder pid and the timeout, with the original `LockTimeoutError` as cause.
- [x] `integrations/specsmd/src/run/admission.ts` - `admitRun` takes an optional run state. Called with it from the
  `recordRun` callback, it decides on the locked state. Called without it, it stays the preliminary read-only check.
- [x] `integrations/specsmd/src/run/start.ts` - the preliminary admission stays before the plan, so a refused bolt
  still stops before the backend probe and a dry run still reports it. The deciding admission and the run entry are
  written through the `recordRun` callback.
  - Failures of `aidlc-git bolt start` start with `git failure:` and name the command. A non-zero exit keeps its exit
    code and no longer claims a rollback. A timeout, a spawn failure, or an exit 0 without the JSON result or without
    worktree and branch also names the planned branch and worktree, says they may exist and are left in place, and
    claims no removal.
  - The rollback (run files, starting run entry) is a separate step that reports its failures. The original error is
    thrown unchanged when the rollback succeeds. When the rollback fails, its text is appended after the original
    message and the exit code of the original error is kept.
  - The `--resume` refusal for an unregistered worktree starts with `missing worktree:`.
- [x] `integrations/specsmd/src/run/run-state.ts` - `findRunOfWorktree` no longer skips errors.
  - A failing or unstartable `git worktree list --porcelain` is a `RunRefusedError` that names `git failure`, the
    command and the path.
  - An invalid `run-state.json` rejects with the `bad record` error of the reader.
  - Only directories under `memory-bank/intents` are read, and a missing intents directory still means no runs.
- [x] `integrations/specsmd/src/run/questions/commit-events.ts` - new `CommitEventsError` (code `events-commit`, exit
  1, not a `RefusalError`). Every git step of the events commit that fails raises it, with the event log path, the
  work tree, the step, the git command and the git output.
- [x] `integrations/specsmd/src/run/integration.ts`
  - The real integrate step passes `--json`.
  - `integrateRun` resolves the topic worktree and takes the lock `<git-common-dir>/aidlc/finish-<sha256-16>.lock`
    with `withLock`; the hash is taken over the resolved topic path. The lock timeout is twice the integrate timeout.
    Under the lock it reads the run again and does the whole integration.
  - The run is the active run, or the latest run when its status is `finished` (`integrableRun`).
  - Only `result.mode: "pr"` of the last JSON line of stdout, or a non-zero exit, counts as not merged; an exit 0
    without JSON counts as merged.
  - A run that is not merged is returned unchanged with status `active` (or `finished` for a retried ended run), the
    integrate exit code, the `--continue` procedure, `mode`, `reason` and the MR/PR title and body.
  - A merged run gets `markFinished` (skipped when it already ended), then the events commit, then `markIntegrated`.
    A failing events commit is wrapped in a `CommitEventsError` that names the cause and says that the run is finished
    and not integrated.
  - The local `git` helper messages start with `git failure:`.
  - The completion check refuses a bolt worktree that does not exist with `missing worktree:` and the path. This runs
    after the already-integrated check, so a removed worktree of a merged bolt still passes.
- [x] `integrations/specsmd/src/run/finish.ts`
  - `finishRun` looks up the run with `integrableRun` for outcome `completed` and with `activeRun` for `failed`.
  - It reuses an existing `construction.worker` record of the bolt that carries the note `run-started:<started>`;
    otherwise it composes and appends a record with that note next to `backend-rule:<rule>`.
  - `finishOutcome` reports a run that was not merged as not integrated, with the reason and the MR/PR text in the text
    output.
  - The JSON `integration` block also carries `status`, `mode`, `reason` and `merge_request`. The exit code is the
    integrate exit code.
- [x] `integrations/specsmd/src/hook/worker-profile.ts`
  - `subagentCommandPrefix` takes an optional bolt. With it, the prefix exports `AIDLC_BOLT=<bolt>` after
    `AIDLC_ROLE=worker AIDLC_BACKEND=subagent`.
  - The hook accepts both the prefix with `AIDLC_BOLT` of the run and the earlier prefix without it.
  - The deny reason names both forms.
- [x] `integrations/specsmd/src/run/brief.ts` - the subagent brief shows the prefix with `AIDLC_BOLT` of its bolt.

## Decisions

- **Admission twice, the second under the lock**: the preliminary `admitRun` before the plan keeps the existing
  behaviour (early exit 3 before the Orca probe, dry run decision). The deciding admission runs inside the `recordRun`
  critical section on the state read there. Two concurrent starts at the limit therefore admit exactly one, and N
  starts admit exactly L. A callback on `recordRun` was chosen over a second lock around start, so the run-state lock
  stays the only lock of `run-state.json`.
- **Run record keyed by the run start**: the note `run-started:<started>` ties a record to its run entry. A retried
  finish (refused completion, `pr`, conflict, refused events commit) finds the record and appends nothing. When a later
  finish uses another outcome, the first record stays (one record per run).
- **Retry of a `finished` run**: after a refused events commit the run is `finished` and no longer active. A completed
  finish accepts the latest run when it is `finished`, skips `markFinished`, and repeats the completion check and the
  integrate step. With the real steps both pass for a merged bolt (already integrated in the topic history). It then
  commits the events and marks the run integrated. A `finished` run that a previous version left after a conflict is
  integrated again by the same path.
- **Finish lock location**: the git common dir of the topic worktree is read with the real `git rev-parse
  --git-common-dir`, not with the injected process runner, because the lock location is not an integration step. When
  it cannot be resolved (topic root that is not a git work tree, as in the injected-step tests), the lock is
  `<tmpdir>/aidlc-finish-<hash>.lock`. Finishes stay serialized and never fail for this reason.
- **Not-merged status `active`**: `IntegrateRunResult.status` gains `active`. It is a result status, not a run status;
  the run entry keeps its recorded status (`starting`/`running`) and `ended: null`.
- **Class names in messages**: the classes are fixed text prefixes (`bad record:`, `lock timeout:`, `git failure:`,
  `missing worktree:`) on the existing typed errors. The exit codes did not change (bad record 5, git failure and
  missing worktree 3 for refusals, the `aidlc-git bolt start` exit code, lock timeout 1).
- **Legacy subagent prefix**: the earlier prefix without `AIDLC_BOLT` stays accepted. `findings-r3.test.ts`,
  `worker-marker.test.ts`, `findings-r1.test.ts` and `.claude/agents/aidlc-bolt-worker.md` (outside the owned paths)
  still use it.

## Deviations

- `subagentCommandPrefix(worktree, bolt)` has an optional `bolt` instead of a required one. `run/profile.ts` (outside
  the owned paths) calls it with the worktree only for the permission-profile allow rule `Bash(export AIDLC_ROLE=worker
  AIDLC_BACKEND=subagent)`. That rule keeps the earlier text until the owner of `profile.ts` passes the bolt.
- `aidlc-git intent finish` (`git/commands/finish.ts`, outside the owned paths) swallows `RefusalError` from its
  events commit. With `CommitEventsError` a failing events commit there now stops `intent finish` instead of passing
  silently. This is the behaviour the plan asks for (callers that swallow `RefusalError` do not hide it).
- Not changed: `schema/run-state.schema.json`, `launch.ts`, `subagent.ts`, `types.ts`, `cli.ts` (no change was needed).

## Conflicts Raised

None.

## Settlement of the Listed Findings

| Finding | Disposition | Basis |
|---------|-------------|-------|
| f-73cc62097fa7 | fixed | `integration.test.ts` "run-finish-integration-state#AC-1 with bolt_integration pr the bolt is not taken as merged ..." and "... the real integrate step runs aidlc-git integrate with --json ...", `finish.test.ts` "run-finish-integration-state#AC-1 finish with bolt_integration pr reports the MR/PR text ..." |
| f-7465aeea0ea4 | fixed | `integration.test.ts` "run-finish-integration-state#AC-2 a non-zero exit of aidlc-git integrate leaves the run active with the reason, for a conflict and for a refusal", updated conflict tests in `integration.test.ts` and `finish.test.ts` |
| f-36c84f023cb4 | fixed | `finish.test.ts` "run-start-admission-lock#AC-2 a finish retried after a refused completion leaves one run record of the run, noted run-started ..." |
| f-3221f77da662 | fixed | `integration.test.ts` "run-finish-integration-state#AC-3 a merged run is marked integrated only after the events commit" and "... a refused events commit is reported with its cause and the run stays finished, not integrated" |
| f-3525e85cfeae | fixed | `commit-events.test.ts` "run-finish-integration-state#AC-3 a refused commit of the event log is a named error, not a RefusalError, ..." |
| f-597880414246 | fixed | `start.test.ts` "run-start-admission-lock#AC-1 two concurrent starts at the limit max_parallel_bolts 1 admit exactly one ..." and the property "for any number N of concurrent starts above the limit L, exactly L are admitted" |
| f-7392304439b9 | fixed | `integration.test.ts` "run-finish-integration-state#AC-4 two finishes in one topic worktree run their integrations one after the other under a lock in the git common dir" |
| f-7f705d4025a8 | fixed | `finish.test.ts` "run-named-causes#AC-1 finish of a run whose bolt worktree is missing names the missing worktree and its path and leaves the run active"; `start.test.ts` "run-named-causes#AC-1 start --resume of a run whose worktree is missing ..." |
| f-912a58adb5b4 | fixed (test-only) | Each clause of the new outcome rule has its own test: `pr` (AC-1 tests), non-zero exit (AC-2 tests), exit 0 without JSON counts as merged (`finish.test.ts` "aidlc-run-wiring#AC-4 finish integrates ...", `integration-fixes.test.ts` f-17a739ca29b0), and events commit before integrated (AC-3 tests). No test can fail before a test-only change (manual criterion run-named-causes#AC-2). |
| f-fd0c90407ed0 | accepted | The previous runner format of `run-state.json` never left the unreleased feature branch, so no reader of it exists. A file in that format is reported as `bad record:` with file, position and key (`state-causes.test.ts` "state with an invalid run entry names the bad record and the file"). |
| f-819d59671d8d | already closed | `finish.test.ts` "aidlc-run-wiring#AC-4 finish integrates the bolt branch whose record the worker completed, from the topic worktree, without running the completion script, marks the run integrated and commits the events" (now also asserts `--json`) |
| f-c7caf78bc189 | fixed | `start.test.ts` "run-named-causes#AC-1 a failing rollback is appended to the error of the failed start and never replaces it" |
| f-dc0c768f980c | fixed | `start.test.ts` "run-named-causes#AC-1 a git step that fails after aidlc-git created the worktree names the command, the branch and the worktree and claims no rollback of them"; a timeout or spawn failure of the git step takes the same named path |
| f-e0c4032fb970 | fixed | `state-causes.test.ts` "run-named-causes#AC-1 a failing git worktree list is reported as a git failure ..." and "... an unreadable run-state.json is reported as a bad record with the file, not skipped" |
| f-17db53f730a2 | fixed | `worker-profile.test.ts` "run-start-admission-lock#AC-3 the prefix of a subagent bolt worker exports AIDLC_BOLT ...", `brief.test.ts` "run-start-admission-lock#AC-3 the brief of a subagent worker gives the command prefix that exports AIDLC_BOLT ..."; finish under any worker role is refused (finish-isolation, `finish.test.ts` "finish-refused-for-worker#AC-1 ...") |
| f-f2f5b5b7d843 | fixed | same tests as f-17db53f730a2 |
| f-45133c0a7644 | fixed (test-only) | Already asserted by `start.test.ts` "bolt-runner-contract#AC-6 ..." (the dry-run worktree equals the worktree of a real start); no failing-before test is possible (manual criterion run-named-causes#AC-2). |
| f-3650b45734e6 | fixed (test-only) | Already asserted by `brief.test.ts` "bolt-runner-contract#AC-4 the brief sends every question ..." (the exact question rule); no failing-before test is possible (manual criterion run-named-causes#AC-2). |
| f-9b6fc93ff9fd | accepted | The `bolt-start` skill is vendored text outside the owned paths; it is handed to the docs-sync bolt. |
| f-e7b546d9ac1e | accepted | Criterion wording of a closed intent; decision f-ff182667d8a1 stands. |
| f-11faf237760d | accepted | Message of the gate decision guard (`gate/loop/context.ts`), outside the owned paths; the refusal itself is unchanged. |

## Green Gate

- Last green report: none yet (first attempt of round 1)
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

- The run-state lock timeout tests wait for the default `withLock` timeout (10 s each).
- `src/hook/hook-cli.test.ts` and `src/hook/bash-rules-autonomy-hook.test.ts` fail when they run inside an active
  bolt run of this repository: their decisions name the live permission profile of the running bolt instead of the
  fixture. The failures do not depend on this change.
- Formatting with prettier could not be run in this phase (outside the permission profile); typecheck and eslint pass.
