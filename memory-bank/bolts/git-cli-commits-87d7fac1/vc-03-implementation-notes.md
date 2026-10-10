---
stage: implement
bolt: git-cli-commits-87d7fac1
created: 2026-10-10T22:45:00Z
---

# Implementation Notes - git-cli

## Summary

The stubs of the message templates, `aidlc-git commit` and `aidlc-git integrate` were replaced by working code, and
`aidlc-git status` now reads its records from the current tree, every worktree of `git worktree list` and the tips of
the work branches. All 41 test files of `src/git` pass (605 tests); typecheck, lint, prettier check and build report
no problems.

## Files Changed

- [x] `integrations/specsmd/src/git/messages/changes.ts` - parsing of the `-z` name-status output, module of a path, grouping by module, one-line quoting of values with control characters, text of the change list.
- [x] `integrations/specsmd/src/git/messages/diff.ts` - staged diff below pathspecs and diff of a work branch against the topic branch (`topic...branch`), both with `-z --no-renames`; a failing git call is a refusal naming the arguments.
- [x] `integrations/specsmd/src/git/messages/templates.ts` - fixed-subject templates for stage, completion, integration and integration-record commits, the MR/PR text with four sections, and `assertValidMessage` that refuses (exit 3) with every problem of `validateCommitMessage`.
- [x] `integrations/specsmd/src/git/commands/commit-paths.ts` - stage paths of a bolt stage, `complete` and an intent stage; `toPathspec` builds `:(top,glob)` pathspecs and refuses empty, NUL, absolute, `:`-prefixed, `-`-prefixed and `..` entries.
- [x] `integrations/specsmd/src/git/commands/commit-files.ts` (new) - private temporary files removed in `finally`, `git status` entries, current branch, literal pathspec, git output text, and the reader of a `bolt.md` record (intent, unit, `owned_paths`, `git:` block).
- [x] `integrations/specsmd/src/git/commands/commit.ts` - `aidlc-git commit`: usage checks, detached/protected/recorded-branch checks, staging of the changed files of the stage paths, validation of the message, commit of those files only, warnings for changes outside the stage paths, restoration of the index bytes on any failure before the commit exists.
- [x] `integrations/specsmd/src/git/commands/integrate-resolve.ts` - topic worktree resolution against `git worktree list`, work branch and worktree resolution (recorded or built name), recorded provider, and the recorded integration (`integrated_commit` / `<stage>_integrated_commit`) when the topic contains it.
- [x] `integrations/specsmd/src/git/commands/integrate.ts` - `aidlc-git integrate`: dirty checks, `nothing to integrate`, `pr` mode, `--no-ff` merge in the topic worktree with the rendered message, conflict abort (exit 6), ancestor check, record commit, rollback, removal through the recorded provider, rerun of an interrupted run.
- [x] `integrations/specsmd/src/git/commands/status-sources.ts` (new) - cached reader of the current tree, worktrees and branch tips with one warning per unreadable file, and the key-by-key merge of `git:` blocks.
- [x] `integrations/specsmd/src/git/commands/status.ts` - merge of records by precedence, bolts found through the built branch name and `git worktree list`, `integrated` by the recorded commit, state `unknown` with warnings, `warnings` in the JSON result and on stderr.
- [x] `integrations/specsmd/src/git/state/git-events.ts` - added `parseGitEvents` (rows of the events table); used by status to read the start commit of a branch.

## Decisions

- **Index restoration instead of a temporary index**: `commit` stages the changed files, builds the message from the staged diff and commits them with `--only` semantics (pathspec file, literal pathspecs). The bytes of the index are saved first and written back when validation or the commit fails, so the history and the index stay as before. A temporary index would need an environment for the git runner, which the shared runner does not accept.
- **Changed files found with `git status`**: `git add` fails on a pathspec without a match, but an `owned_paths` entry without files must not prevent the commit. The files of the stage paths and the files outside them are taken from `git status -z --no-renames`; the pathspec file holds one literal entry per file.
- **Warning as one string**: the changes outside the stage paths are one warning listing the paths (quoted when they hold control characters); it is also logged to stderr.
- **Integration message order**: the line `Merge <branch> into <topic>.` comes first, the caller summary second, then the change list (the plan and the story differ; the tests require only that both precede the list).
- **Record commit after the merge**: `integrated_commit` is the merge commit; the bolt (or intent) file and the log are written, staged and committed by one commit using the record template. The merge and the record commit are the only commits of a run.
- **Rollback**: on any failure after the merge the topic worktree is reset to the pre-merge commit only when `HEAD` is the merge commit or the record commit made by this run; files created by the run (a new log) are removed. The failure is returned as a generic error (exit 1) with the cause, the rollback result and the kept branch and worktree.
- **Ancestor check**: after the merge `merge-base --is-ancestor` runs before anything is written or removed; a failure is exit 1 (the provider's own check, a refusal with exit 3, stays as a second guard). Removal calls the recorded provider; the Orca provider deletes the branch itself, and the git provider deletes it after its own ancestor check.
- **Resolution inputs**: the intent block and the bolt record come from the current tree (the bolt record falls back to the topic worktree); the recorded integration comes from the topic worktree, where the record commit is written. The provider comes from the `git:` block in the work worktree, then the current tree, default `git`.
- **Status merge state**: a stage entry with `<stage>_integrated_commit` is `integrated`; an unreadable merge target or a failed `git rev-list` is `unknown` with a warning; a branch whose tip equals the start commit of its `branch-created` row is `unmerged`; otherwise the existing rule (tip is a non-first parent of a merge commit reachable from the target) applies. Bolt ids come from the bolt directories of the current tree and from the work branch names of the intent; a bolt record of another intent is ignored.
- **No new helper beyond the owned paths**: the new files `commit-files.ts` and `status-sources.ts` match the owned patterns `commit*.ts` and `status*.ts`.

## Deviations

- `resolveWorkBranch` takes the resolved topic worktree as a fourth argument and `ResolvedWork` gained `baseCommit`; the stub signature had neither. Both are internal to `integrate`.
- `recordedIntegration` is an added export of `integrate-resolve.ts`; the plan names only `resolveWorkBranch` and `resolveTopicWorktree`.
- `commit` calls `openEnvironment` with empty dependencies because `createCommitCommand` takes none; no Orca client is used.
- In a rerun after an interrupted run the result has `record_commit: null` (no record commit is made).

## Conflicts Raised

None

## Green Gate

- Last green report: none yet; the green gate is run by the orchestrator.
- Attempts in this round: 0

## Dependencies Added

None

## Developer Notes

- `git status`, `git add` and `git commit` receive their file lists through a NUL-separated pathspec file, so the number of files is not limited by the argument length.
- The `commit-msg` hook of the repository runs for the stage commits, the merge commit and the record commit; a refusal by a hook is an exit 3 for the merge (the started merge is aborted) and an exit 1 with rollback for the record commit.
- `bolt start` and `stage start` (`start.ts`) are not changed; the refusal text and the start-time rollback deferred by the plan stay deferred.

## Fix round 1

### Files changed

- `integrations/specsmd/src/git/commands/integrate-resolve.ts`
- `integrations/specsmd/src/git/commands/integrate.ts`

### Decisions

- `readIntegrationIntent` (new export) reads the intent git block from the current tree first; when that raises a refusal, it searches the other registered worktrees and prefers one that records `<stage>_branch` of the integrated stage. The error of the current tree is raised when no worktree has a record. Reason: topic start leaves the record only in the stage worktree.
- `resolveTopicWorktree` takes the integration target as a third argument and reads the intent through `readIntegrationIntent`; `resolveWorkBranch` uses the same function. `integrate` passes `options.target`.
- `recordedIntegration` treats a missing `requirements.md` in the topic worktree (ENOENT) as no record; other read errors are still raised.
- Stage provider order: `<stage>_provider` of the work worktree, then `<stage>_provider` of the current tree, then the generic `provider` of the work worktree, then of the current tree. Bolt targets are unchanged.
- Two repro tests were amended after conflict c-3028e568b9a8 was resolved as test-wrong; the production behavior above follows the amended tests.

### Deviations

- `resolveTopicWorktree` signature gained the `target` argument, which the plan does not list; internal to `integrate`.

### Verification

- `npx vitest run src/git`: 42 files, 608 tests passed.
- typecheck, lint (max-warnings 0) and build: no errors.
- Dependencies added: none.

## Fix round 2

- Finding f-8cf8aa0f22cb: `aidlc-git status --intent <id>` run from the topic worktree exited 3 "intent not found" when the intent directory existed only in an inception or stage worktree.
- Changed file: `integrations/specsmd/src/git/commands/status.ts`. `status-sources.ts` is unchanged.
- The existence check of the requested intent now runs after the source reader is opened. An intent is known when its directory exists in the current tree, in any registered worktree of `git worktree list`, or when `memory-bank/intents/<id>/requirements.md` exists on the tip of a local branch (new function `existsElsewhere`).
- The refusal message for an unknown intent now states that the directory is absent from the current tree, every worktree and every local branch; exit code 3 is kept.
- The git block, bolts and branch entries are read with the unchanged source order (current tree, other worktrees, branch tips), so the inception and bolt work worktrees are reported.
- `status` without `--intent` is unchanged: it lists the intents of the current tree only.
- No dependency added; no plan deviation; no conflict raised.
- Result: `vitest run src/git` 43 files, 609 tests passed; typecheck, lint (zero warnings) and build clean.

## Extra fix round

Findings f-acd95368de47, f-39bbec72936b, f-3874bba9822b. Tests: `integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts` (8 tests).

- `integrations/specsmd/src/git/commands/integrate-resolve.ts`: `resolveWorkBranch` refuses (exit 3) a work branch, recorded or built, that equals the topic branch or is listed in `protected_branches`; the check runs before the branch-existence check, so nothing is merged or removed.
- `integrations/specsmd/src/git/commands/integrate.ts`, pr mode: the rendered title and body (all MR/PR sections, including `--breaking` and `--verification` text) are validated with `assertValidMessage` before being returned; a forbidden-pattern match exits 3 and returns no title or body.
- `integrations/specsmd/src/git/commands/integrate.ts`, rerun: new `assertRecordCommitted` runs before `removeWork` when `integrated_commit` is already recorded; it refuses (exit 3) while the state file or the log of the record shows as changed in the topic worktree status. The work branch and worktree are kept and no success is reported. Completing the record commit on rerun was not implemented; the rerun refuses.
- `messages/templates.ts` unchanged. No dependencies added. No deviations from the plan.
