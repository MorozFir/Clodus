---
stage: implement
bolt: worker-launch-fixes-6d7e2dab
created: 2026-11-06T20:45:00Z
---

# Implementation Notes - worker-launch

## Summary

The Orca launch of `aidlc-run start` now carries a readiness wait (`<binary> terminal wait --terminal {terminal}
--for tui-idle --timeout-ms 300000`) between `prepare` and `argv`, printed as a `wait:` line and returned as
`launch.wait`; the `bolt-start` skill runs it before `launch.argv` and stops on a timeout. The worker profile allows
`orchestration` of bare `orca` next to the resolved binaries, `date`, `echo`, `which` and the completion script of the
bolt with `node`. An isolated start runs `npm ci` in the new worktree when it holds a `package-lock.json`, and a resume
installs only when the worktree has no `node_modules`.

## Files Changed

- [x] `integrations/specsmd/src/run/launch-wait.ts` - stub replaced: holds the wait timeout constant (300000 ms) and
  `waitTimeoutMessage`, whose text names the terminal (twice), the `terminal wait --for tui-idle` step, the timeout in
  milliseconds and that the task was not sent.
- [x] `integrations/specsmd/src/run/launch.ts` - `OrcaLaunch` gains the required `wait` array; `buildOrcaLaunch` builds it
  with the same binary as `prepare` and `argv`, the `{terminal}` placeholder and the timeout from `launch-wait.ts`.
  `AgentLaunch` (single-step launch of other clients) is unchanged.
- [x] `integrations/specsmd/src/run/start-install.ts` - stub replaced: `installDependencies` does nothing without a
  `package-lock.json`, otherwise runs `npm ci` with the worktree as working directory and a 900000 ms timeout; a
  rejected process call (spawn failure, timeout) and a non-zero exit or a signal become a `RunRefusedError` (exit 3)
  whose message names `npm ci`, the worktree and the exit status or signal with the first stderr line. New exported
  helper `dependenciesInstalled` tests for `node_modules` in a worktree.
- [x] `integrations/specsmd/src/run/start.ts` - the text output prints `wait:` between `prepare:` and `launch:` when the
  launch has a wait. `runStart` calls `installDependencies` after `aidlc-git bolt start` and before the brief and the
  profile are written, for every backend other than `session` (the backends that run `bolt start --isolated`); a failure
  goes through the existing rollback path (brief, profile and starting run entry removed, branch and worktree named and
  left in place, exit code of the refusal kept). `runResume` installs after the dry-run return and before `resumeRun`
  when the recorded worktree differs from the root and has no `node_modules`. Docstrings of both functions updated.
- [x] `integrations/specsmd/src/run/profile.ts` - new allow rules `Bash(date:*)`, `Bash(echo:*)`, `Bash(which:*)`,
  `Bash(node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt>:*)`; the `orchestration` rules are built for bare `orca`
  plus the resolved binaries when `orcaBinaries` is non-empty. Docstrings updated.
- [x] `.specsmd/aidlc/skills/construction/bolt-start.md` - step 7, `orca` item: run `launch.prepare`, note the terminal
  handle, run `launch.wait` with it, stop and report the terminal on failure or timeout without running `launch.argv`,
  then run `launch.argv` with the same handle.
- [x] `third_party/specsmd/patches/worker-launch-ready.patch` - new patch with the single hunk of the step 7 change, in
  the normalized form of the vendor tool (`diff --git a/... b/...`, `---`/`+++`, no `index` line, three context lines);
  identical to the hunk `git diff` prints for the file against HEAD.

## Decisions

- **Timeout value**: 300000 ms for the readiness wait, since an agent that updates itself before it becomes idle takes
  minutes; one constant in `launch-wait.ts` feeds both the argv and the timeout message.
- **Bare `orca` only with an Orca launch**: the bare-name rule is added only when the profile names Orca binaries
  (backend `orca`), following the existing contract that a profile without Orca binaries has no `orchestration` rules;
  a subagent worker receives no Orca messages. Alternative considered: always allow bare `orca orchestration`.
- **Node rule shape**: one prefix rule naming the relative script path and the bolt id, so the documented
  `--summary "<text>"` argument of the script stays allowed while other scripts, inline code, other bolt ids and the
  script without a bolt id stay denied (the word-prefix semantics of allow rules prevent a longer bolt id from matching).
- **Install placement**: before the run files are written so that the existing rollback leaves no brief or profile;
  in resume before `resumeRun` so that a failed install leaves the run state unchanged.
- **Session detection on resume**: the recorded worktree equal to the root marks a session run (no install), because
  the backend of a resume may differ from the backend of the original start.
- **`waitTimeoutMessage` has no caller in code**: `aidlc-run` does not run Orca commands (the start test asserts no
  `terminal wait` call); the coordinator runs the wait per the skill, and the function provides the failure text named
  in the plan.

## Deviations

None.

## Conflicts Raised

None.

## Green Gate

- Last green report: none yet; the green gate is run by the orchestrator.
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

- `third_party/specsmd/UPSTREAM.yaml` was left unchanged as instructed: the new patch has no `patches` entry yet
  (base sha256 of `bolt-start.md` before the change, result sha256 after), so the vendor drift check of the repository
  sees `bolt-start.md` modified and the patch unregistered until the entry is recorded.
- Bolt test files pass when run one per call: `launch.test.ts` 11, `profile.test.ts` 14, `start-install.test.ts` 5,
  `start.test.ts` 47. Typecheck and lint of `integrations/specsmd` pass with zero warnings. `src/vendor`,
  `src/hook/worker-profile.test.ts`, `src/run/source-scan.test.ts` and `test/run-wiring.test.ts` pass.
- 29 tests in `src/hook/hook-cli.test.ts`, `src/hook/hook-spawn.test.ts` and `src/hook/bash-rules-autonomy-hook.test.ts`
  fail when run inside a worker terminal: the spawned hook inherits the worker marker variables of the session and
  denies against this bolt's own profile (the deny text names `memory-bank/bolts/worker-launch-fixes-6d7e2dab/run/permissions.json`).
  The files changed here are not on that path; the tests are expected to pass outside a worker environment.
