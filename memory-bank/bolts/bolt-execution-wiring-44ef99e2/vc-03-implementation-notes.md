---
stage: implement
bolt: bolt-execution-wiring-44ef99e2
created: 2026-10-28T23:59:00Z
---

# Implementation Notes - bolt-execution (wiring)

## Summary

The runner, scheduler and question modules are joined in one `aidlc-run`. `start` asks the scheduler for admission,
records the run in the scheduler's `run-state.json` and sets the worker handle; `start --resume` continues a recorded
run; `finish` completes the bolt record, integrates the bolt branch from the topic worktree, marks the run integrated
and commits the coordinator events; `aidlc-git intent finish` commits uncommitted event lines first; the scheduler reads
`memory-bank/execution.yaml` through the runner's loader. All locked tests of the bolt pass except one
(see Conflicts Raised).

## Files Changed

- [x] `integrations/specsmd/src/run/cli.ts` - routes `plan|next|state|cleanup` and `ask|inbox|answer` to the real command
  modules (scheduler context gets `RunDeps.scheduler` as ports; the question context gets environment and cwd); `start`
  gains `--resume` and `--handle`; `finish` summary mentions integration.
- [x] `integrations/specsmd/src/run/questions/commands.stub.ts`, `integrations/specsmd/src/run/scheduler/commands.stub.ts` -
  deleted.
- [x] `integrations/specsmd/src/run/questions/commands.ts` - exports `QUESTION_COMMANDS`.
- [x] `integrations/specsmd/src/run/scheduler/commands.ts` - exports `SCHEDULER_COMMANDS` and `integratedSet` (reused by
  the admission).
- [x] `integrations/specsmd/src/run/admission.ts` - `admitRun`: bolts of the intent, loop state, limits of the single
  loader, free memory (read only when a threshold applies) and integrated set go to `admitStart`; a refusal is a
  `RunRefusedError` (exit 3) with the scheduler message; nothing is written.
- [x] `integrations/specsmd/src/run/integration.ts` - `integrateRun` and `defaultIntegrationSteps` (topic worktree
  lookup, completion, integration, events commit).
- [x] `integrations/specsmd/src/run/start.ts` - validation, admission, `recordRun` before the git step, `setPlace` when
  the created place differs from the planned one, `setHandle` for `--handle`, rollback with `removeStartingRun`;
  `--resume` path (`resumeRun`, registered-worktree check, no admission, no git step); `GIT_ENTRY` exported.
- [x] `integrations/specsmd/src/run/finish.ts` - appends the model-run record, then calls `integrateRun`; result carries
  the integration, exit code is the `aidlc-git integrate` code on a conflict.
- [x] `integrations/specsmd/src/run/run-state.ts` - facade over `scheduler/state.ts` (`activeRun`, `findRunOfWorktree`,
  re-exports of the reader); own writer and validator removed.
- [x] `integrations/specsmd/src/run/scheduler/state.ts` - new `markIntegrated`, `setPlace`, `removeStartingRun`,
  `isValidHandle`; lock directory renamed from `.run-state.lock` to `.run-lock`.
- [x] `integrations/specsmd/src/run/scheduler/limits.ts` - `loadExecutionLimits` delegates to the runner loader; own
  YAML parser removed (`parseExecutionLimits` deleted); `DEFAULT_LIMITS` kept as a fixture value.
- [x] `integrations/specsmd/src/run/scheduler/index.ts` - export list follows (`markIntegrated` added,
  `parseExecutionLimits` removed).
- [x] `integrations/specsmd/src/run/scheduler/ports.ts` - exports `parseWorktrees`.
- [x] `integrations/specsmd/src/run/scheduler/cleanup.ts` - does not ask git for worktrees when the intent has no run.
- [x] `integrations/specsmd/src/run/execution-config.ts` - new `loadExecutionSettings` returns the config and the keys the
  file sets itself; `loadExecutionConfig` is built on it.
- [x] `integrations/specsmd/src/run/types.ts` - `RunDeps.scheduler` and `RunDeps.integration`.
- [x] `integrations/specsmd/src/git/commands/finish.ts` - commits uncommitted `events.jsonl` lines when the current
  branch is the topic branch, before `runTopicFile`.

## Decisions

- **Events and model-run commit before integrate**: `aidlc-git integrate` refuses a topic worktree with uncommitted
  files, and `finish` writes the run record and the question events there. The default `integrate` step therefore
  commits the bolt's `model-runs.jsonl` and `events.jsonl` first; `commitEvents` runs again after a successful merge
  for lines that appeared meanwhile. Kept inside the step so `integrateRun` keeps the order complete, integrate,
  events.
- **Already integrated**: the default `integrate` step reads `IntegrationHistory` of the topic worktree and returns
  success without running `aidlc-git integrate` when the bolt is already integrated.
- **Completion**: the default `complete` step skips `bolt-complete.cjs` when `bolt.md` of the bolt worktree is already
  `status: complete`; otherwise it runs the script in the bolt worktree and commits `memory-bank` changes on the bolt
  branch.
- **Non-zero `aidlc-git integrate`**: any non-zero exit (conflict is exit 6) marks the run `finished`, not
  `integrated`, commits no events and returns the exit code; the `--continue` procedure is the integrate stderr when it
  names `--continue`. The model-run record is already appended at that point.
- **Handle**: without `--handle` the run stays `starting` with `handle: null`; an invalid `--handle` is a usage error
  (exit 2) before any effect.
- **Resume**: refuses a bolt without a run, an `integrated` run and a worktree not listed by `git worktree list`; the
  previous open run is closed as `failed` by `resumeRun`; a failure after the new run was recorded marks it `failed`.
- **Lock directory name**: `.run-lock` (already in `.gitignore`) so no other `run-state*` entry remains next to
  `run-state.json`, as the existing runner test requires.

## Deviations

- The optional `client` field of the run entry (plan decision 1) is not added. `finish` resolves the assigned client
  with the same call `start` uses (no explicit client), so the field is not needed; `src/schema/run-state.schema.json`
  (outside the owned paths, `additionalProperties: false`) stays unchanged.
- Old runner-shape `run-state.json` files (no `handle`, `limits`, `notes`) are no longer readable; they fail with the
  scheduler's configuration error (exit 5).
- Not in the plan: `cleanup.ts` change (needed by `wiring-routing.test.ts`, which runs `cleanup` in a directory that is
  not a git repository) and the lock directory rename.
- A thrown error of a step before the run is marked (for example a failing `bolt-complete.cjs`) leaves the run active
  and the model-run record already appended; a second `finish` appends a second record.

## Conflicts Raised

- `src/run/finish.test.ts::aidlc-run finish integration on real git repositories > aidlc-run-wiring#AC-4 finish completes
  the bolt record, integrates the bolt branch from the topic worktree, marks the run integrated and commits the events`
  (criterion `aidlc-run-wiring#AC-4`): the test calls `realpathSync` on the bolt worktree after `finish`, but
  `aidlc-git integrate` removes the bolt worktree and branch after the merge, so the path no longer exists. With only
  that call made tolerant (checked on a copy outside the repository) every other assertion of the test passes.

## Green Gate

- Last green report: none yet (`aidlc-gate green` not run by the implementer)
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

- Error classes: the facade now yields the scheduler's `ConfigError` (exit 5) for a broken `run-state.json`; callers
  that catch `AidlcError` (autonomy, hook) keep working.
- `DEFAULT_LIMITS` in `scheduler/limits.ts` differs from the loader defaults (`verifiers_per_bolt`, `min_free_memory_mb`)
  and is only used by fixtures.

## Fix round

Changed file: `integrations/specsmd/src/run/integration.ts`.

- f-ac284ea98ddf: `CompleteInput` gained `topicRoot`; the default completion step runs `bolt-complete.cjs` from the topic worktree path (cwd stays the bolt worktree).
- f-17a739ca29b0: `integrateRun` skips `aidlc-git integrate` only when `run.branch` is null, equals the topic branch (`topicBranchOf`), the run has no worktree, or the worktree is the topic worktree; the backend is no longer a criterion.
- f-f67ef9843bd2: the default completion step reads `IntegrationHistory` of the topic worktree before `bolt.md` of the bolt worktree; an integrated bolt returns success without reading the worktree. An unreadable history (`RefusalError`) counts as not integrated.
- Deviation: the topic-worktree condition was added to the skip rule to keep the existing test EC-4 (run in the topic worktree, branch not named in requirements) passing.
