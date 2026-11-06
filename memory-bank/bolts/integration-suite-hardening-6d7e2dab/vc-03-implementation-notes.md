---
stage: implement
bolt: integration-suite-hardening-6d7e2dab
created: 2026-11-06T19:27:00Z
---

# Implementation Notes - integration-suite

## Summary

`aidlc-git integrate` now reads the suite commands from `memory-bank/git.yaml` of the topic commit before the merge, on
both the plain path and `--continue`, and handles an error thrown by the suite step like a failed suite: the topic
branch is reset to the pre-merge commit and the bolt worktree and branch stay, so a rerun merges again and runs the
suite before removal. `aidlc-git intent finish` refuses (exit 3) a suite run on a dirty topic worktree and names the
files. `aidlc-gate fix-pass` accepts any confirmed load-bearing high or critical finding with confidence >= 0.7, and
`.gitattributes` merges `memory-bank/bolts/*/model-runs.jsonl` with the union driver. The ten locked tests pass.

## Files Changed

- [x] `integrations/specsmd/src/git/commands/integrate.ts` - the suite step of a merge carries its commands, read from
  the topic commit before the merge (new helper `mergeSuite`, called before `git merge` on the plain path and before
  `git commit` on `--continue`); `suiteOnMerge` no longer reads `environment.config.suite`; an error thrown by
  `suiteOnMerge` goes through the new `rollbackSuiteError`, which calls the existing `rollback`, keeps the bolt
  worktree and branch, and throws an error naming the original error and the rollback result (a refusal stays a
  refusal; another error keeps its exit code; a rollback that did not restore the pre-merge commit is exit 1); the
  text of the kept branch and worktree moved into the shared helper `keptText`; header and function comments updated.
- [x] `integrations/specsmd/src/git/suite/topic-suite.ts` (new) - `suiteCommandsAt`: lists `memory-bank/git.yaml` in a
  commit with `git ls-tree`, reads the blob with `git cat-file`, parses the YAML and validates it with the existing
  `validateGitConfig`, returning `suite.commands`; a commit without the file gives the default commands; a path that is
  not a regular file, an unreadable object, invalid YAML or an invalid configuration is a `GitConfigError` (exit 7).
- [x] `integrations/specsmd/src/git/commands/finish.ts` - `suiteGate`, when no passing result exists for the tip,
  reads `statusEntries` of the topic worktree; any staged, modified or untracked file other than the MR/PR file of the
  intent gives exit 3 with the file names quoted through `oneLine`, before any suite command runs and before any
  result is written; the result JSON lists the files. Doc comment updated.
- [x] `integrations/specsmd/src/gate/loop/commands-fix-pass.ts` - `isFixable` accepts a load-bearing finding that is
  `ac-not-met`, or of severity high or critical with confidence >= 0.7, without the former condition on the `security`
  reporter; the constant is renamed `HIGH_MIN_CONFIDENCE`; the refusal text and the doc comments state the new rule.
- [x] `.gitattributes` - adds `memory-bank/bolts/*/model-runs.jsonl merge=union` with a bilingual comment; the existing
  line is kept.

## Decisions

- **Loader placed in `git/suite/topic-suite.ts`**: the task allowed a loader in `git/config/config.ts`, but that file is
  outside the owned paths of the bolt and the write was denied. The new module reuses the exported
  `validateGitConfig` and `DEFAULT_GIT_CONFIG`, so validation is the same as `loadGitConfig` (except the git
  branch-name check of `target_branch` and `remote`, which does not concern the suite).
- **Commands resolved before the merge or commit**: the pre-merge configuration is read before `git merge` (plain
  path) and before `git commit` (`--continue`), so an invalid topic configuration stops the command with nothing
  merged or committed.
- **Object database instead of a work tree**: the file is read from the commit by object id, not from the work tree
  where the command runs nor from the merged or staged tree, so neither the bolt branch nor the checked-out branch of
  another work tree selects the commands. The validation root is the repository root of the command, as for
  `loadGitConfig`.
- **Exit code of a suite step error**: a restored rollback keeps the exit code of the original error (for example 7
  for an invalid `AIDLC_GATE_COMMAND_TIMEOUT_MS`), so the cause class stays visible to callers; a refusal stays exit 3.
- **MR/PR file excluded from the dirty check of `intent finish`**: the file `memory-bank/intents/<intent>/merge-request.md`
  is the output of `intent finish` and is rewritten by it; counting it broke the existing tests `finish.test.ts` (EC-8,
  a run that passes replaces an existing file) and `pr.test.ts` (EC-2, prepare then finish). Only that exact path is
  excluded.
- **Refusal text lists every file**: the story asks to name the files; the list is not truncated.

## Deviations

- The topic-commit configuration loader is a new file under `integrations/specsmd/src/git/suite/` instead of an
  addition to `integrations/specsmd/src/git/config/config.ts` (not an owned path of the bolt). Production globs of the
  plan cover the new file.
- The dirty check of `intent finish` ignores the MR/PR file of the intent (see Decisions); the plan does not mention
  this exception.

## Conflicts Raised

None.

## Green Gate

- Last green report: not run in this phase (`aidlc-gate` is run by the orchestrator)
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

- Bolt tests: the five locked files pass (10 tests). `vitest run src/git src/gate/loop` passes after the MR/PR file
  exception (two failures before it, see Decisions); `vitest run src/run` passes; `typecheck` and `lint` of
  `integrations/specsmd` pass. `format:check` (prettier) could not be run under the permission profile of the bolt.
- `docs/*/verification/loop.md` still describes the former fix-pass rule; the story assigns that update to
  `guards-docs-sync`.
