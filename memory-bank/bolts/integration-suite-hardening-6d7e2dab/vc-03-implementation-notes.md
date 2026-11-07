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
  `suiteOnMerge` goes through `rollbackSuiteError`; it and `rollbackFailedSuite` share the new helper `revertMerge`,
  which calls the existing `rollback`, keeps the bolt worktree and branch and names the rollback result (a rollback
  that did not restore the pre-merge commit is exit 1); the error thrown after a restored rollback names the original
  error and keeps its exit code; the text of the kept branch and worktree is in the helper `keptText`; header and
  function comments updated.
- [x] `integrations/specsmd/src/git/suite/topic-suite.ts` (new) - `suiteCommandsAt`: lists `memory-bank/git.yaml` in a
  commit with `git ls-tree`, reads its blob with `git cat-file`, parses YAML in memory and validates it with
  `validateGitConfig` against the repository work tree, returning `suite.commands`; a commit without the file gives
  the default commands. Invalid YAML or configuration is a `GitConfigError` (exit 7); YAML errors retain their cause
  and identify the configuration and commit. Git-level validation of `target_branch` and `remote` is preserved.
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
  outside the owned paths of the bolt and the write was denied. The module uses the same YAML parser and exported
  schema validator as `loadGitConfig`. Its validation root is the actual repository work tree, so absolute and
  relative `worktree_root` values retain their confinement to the repository parent. The two branch-name checks
  use the shared `gitAcceptsBranchName` helper because the loader's combined branch validator is private.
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

## Fix Pass 1

The epoch-2 regressions for `f-8c94ceb2df07` and `f-f16c2ae61f49` reproduce both rejection of a valid absolute root
outside temporary extraction and acceptance of a root valid only for the temporary parent. The loader now validates
the parsed committed document against `cwd` without materializing a file. The six preserved-contract tests cover
defaults, malformed YAML, suite arguments, unknown keys, branch names and blob-read error context.

Removing temporary extraction also removes its `mkdtemp`, `mkdir`, `writeFile` and `rm` failure sites. This is a
consequence of the validation-root fix; unselected `f-aaf531fd610b` remains subject to the coordinator's disposition,
with its pre-fix filesystem evidence preserved separately. No test, lock, ledger or historical usage record was
changed by this implementation.

The first fix-pass green gate passed tamper, build and typecheck, then failed lint on the new locked regression
file (`require-await` and `no-unsafe-assignment`). Conflict `c-be31c702bddf` was resolved as `test-wrong` by the
coordinator with recommendation. The minimal test-only correction preserves every name, input and behavioral
assertion; targeted tests (8/8), lint and typecheck then passed. The supported amendment lock created epoch 3
with 660 files, no warnings, and the prior epochs and red evidence preserved.

Green attempt 2 passed tamper, build, typecheck and lint, but the full suite failed the pre-existing property test
`integrations/specsmd/src/models/cli/discover.test.ts::discover command > any candidate id is rejected exactly when it fails the id pattern (property)`.
The same test failed the initial implementation's `green-0-2.json`. No test in the bolt's six files failed in
attempt 2. Stability and coverage were skipped after the suite failure.

Green attempt 3 passed (`green-1-3.json`, exit 0): tamper, build, typecheck, lint, full tests, three stability runs
and coverage. No failing, flaky or unreported tests remained. Changed-line coverage is 142/148 (0.9595), changed-branch
coverage 24/27 (0.8889); the loader's 52 changed lines are covered. The gate marked both selected findings FIXED
and returned to reporting in round 1, without another review round.

Validation of the fix: the six bolt test files pass (18 tests, including all eight loader tests), and the build and
typecheck pass. The full green gate remains the executor's next step.
