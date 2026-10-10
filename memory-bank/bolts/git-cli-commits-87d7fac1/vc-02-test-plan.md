---
stage: test
bolt: git-cli-commits-87d7fac1
created: 2026-10-10T21:30:00Z
---

# Test Plan - git-cli

## Summary

161 planned tests in 8 new test files (36 in `commit.test.ts`, 36 in `integrate.test.ts`, 6 in `integrate-recovery.test.ts`,
17 in `status-sources.test.ts`, 16 in `commit-paths.test.ts`, 23 in `templates.test.ts`, 20 in `changes.test.ts`, 7 in
`diff.test.ts`), 7 fast-check property tests, 0 manual criteria. All 47 criteria of `vc-01-plan.md` are covered (4 stories:
12 criteria of render-message-templates, 11 of commit-stage-artifacts, 15 of integrate-work-branch, 9 of status-worktree-sources).
Three unplanned regression tests in `src/git/cli.test.ts` (registration of `commit` and `integrate` in the command tree) pass
against the stubs by construction (the registration in `cli.ts` is part of the stub change), so they are not in the
traceability block. Parameterized cases use `it.each` with a `label` field; the resulting names are listed below.

Tests use temporary repositories with real git and a bare local remote; Orca is `FakeOrca` (`remove` also deletes the
branch); the real `orca` binary is never started; there is no network. Failures that cannot be provoked by the repository
alone are provoked with git hooks (`commit-msg`, `post-merge`, installed into the common hooks directory and pointed to by a
local `core.hooksPath`), a tracked symbolic link (the construction log) and the removal of the root commit object (the
revision walk of status). The clock is injected through `GitCliDeps.now`.

Red run (against the stubs and the unchanged `status.ts`): 161 of 161 failed, 0 passed (pure-function tests and CLI tests on
the sentinel `NotImplementedError`, the status tests on an assertion). All tests were also run against a throwaway reference
implementation in a scratch copy of the package (not part of this change): all of them passed together with the existing
`status*.test.ts` tests, except the test of EC-7 that expects the text `already integrated`, which the reference does not print.

Interface choices fixed by the tests (stories leave them open):

- Text of a message: subject, blank line, optional summary paragraph, blank line, change list; the message ends with one `\n`.
  The change list has a line `<module>:` per module and a line `  <kind> <path>` per change; a module or a path with a control
  character (`\n`, `\r`, `\t`, escape) is written with `JSON.stringify`. `U` and `X` are kinds beyond A, M, D, T.
- `parseNameStatus` takes the `-z` output of `git diff --name-status --no-renames`; an unknown letter becomes `X`.
- `stagedChanges(run, cwd, pathspecs)` runs `git diff --cached --name-status -z --no-renames -- <pathspecs>`;
  `branchChanges(run, cwd, topic, branch)` runs `git diff --name-status -z --no-renames <topic>...<branch>` (last argument `topic...branch`).
- Template inputs: `renderBoltStageMessage({ unit, bolt, stage, summary?, changes })`, `renderBoltCompletionMessage({ unit, bolt, summary?, changes })`,
  `renderIntentStageMessage({ intent, stage, summary?, changes })`, `renderIntegrationMessage({ intent, target, topic, branch, summary?, changes })`,
  `renderIntegrationRecordMessage({ intent, unit?, target, summary?, changes })`, `renderPullRequest({ intent, target, topic, branch, summary?, breaking, verification, changes })`
  with `target = { kind: "bolt" | "stage", id }`; `assertValidMessage(text, config)` returns `text` or throws a `RefusalError` (exit 3) that contains every problem.
- Integration message: the body holds the line `Merge <branch> into <topic>.`, the summary paragraph (when given) and the change list;
  the story criterion and the plan differ on which of the first two comes first, the tests require only that both precede the list.
- MR/PR body: sections `## Summary`, `## Changes per module`, `## Breaking changes`, `## Verification`, each followed by a blank line and
  its content; entries are `- <text>`, an empty section is `None.`; the title equals the integration subject.
- `stagePaths({ kind: "bolt" | "stage", intent, unit?, bolt?, stage, ownedPaths })` returns the bolt directory, the `owned_paths` in
  their order, the unit directory and, for `complete`, `memory-bank/intents/<intent>/requirements.md`; for a stage the intent directory;
  entries are repository-relative without a trailing slash. `toPathspec(entry)` returns `:(top,glob)<entry>`.
- `commit`: `--stage complete` renders the completion message; any other slug the stage message; the recorded branch is `git.branch`
  of `bolt.md` in the current tree, or `<stage>_branch` of `requirements.md` for inception and operations; the paths of the commit are
  the staged paths below the stage paths (an `owned_paths` entry that matches no file does not fail the commit); the result `paths`
  are `{ kind, path }` in the order of git; `warnings` are strings that name the changed files outside the stage paths (also logged to stderr).
- `integrate`: runs from any directory of the repository; the intent and the recorded topic worktree come from the current tree, the
  work branch from the recorded `git.branch` (the `bolt.md` of its worktree) or the name built from the topic, the stage, the bolt and the
  intent, found through `git worktree list`; the provider is the recorded one (`git` without a record); the dirty check and the
  `nothing to integrate` check precede the merge; `pr` mode returns `{ mode, topic, branch, title, body }` and also prints title and body.
  After the merge the record commit contains `bolt.md` (or `requirements.md`) and the log; exit 6 carries `problems` and `result.conflicts`.
- Rerun after an interrupted run (EC-7) is rebuilt in the test by re-creating the branch and worktree at the old tip after a finished run.
- `status`: sources are the current tree, then every worktree of `git worktree list` in order, then every local branch tip; records merge
  key by key (the first non-empty value wins; a non-null `integrated_commit` or `<stage>_integrated_commit` of any source counts); a bolt is
  `integrated` by its recorded `integrated_commit`, else `unmerged` while its branch and worktree exist, else `missing`; JSON `result.warnings` is
  always an array of strings and every warning is also written to stderr. The start commit of a stage branch (EC-2) is taken from the
  `branch-created` row of `<stage>-log.md`; `unknown` is the state when the merge target is unreadable or `git rev-list` fails.

## Tests

- `integrations/specsmd/src/git/messages/changes.test.ts` - parsing of the `-z` output, modules, grouping, quoting, property tests (render-message-templates AC-1, AC-6, EC-1, EC-2).
- `integrations/specsmd/src/git/messages/templates.test.ts` - subjects, bodies, MR/PR sections, `None.`, validation with the default rules, refusal by `assertValidMessage`, property tests (render-message-templates AC-1..AC-5, AC-7, EC-3..EC-5).
- `integrations/specsmd/src/git/messages/diff.test.ts` - staged diff and branch diff on real repositories, body of the integration message equals the diff (render-message-templates AC-1, AC-6).
- `integrations/specsmd/src/git/commands/commit-paths.test.ts` - stage paths and pathspecs (commit-stage-artifacts EC-5, EC-6).
- `integrations/specsmd/src/git/commands/commit.test.ts` - `aidlc-git commit` for bolt, inception and operations stages, refusals, usage, validation, unsafe `owned_paths` (commit-stage-artifacts AC-1..AC-4, EC-1..EC-7; render-message-templates is exercised through it).
- `integrations/specsmd/src/git/commands/integrate.test.ts` - `aidlc-git integrate` for a bolt and for stages, Orca provider, conflict, dirty trees, resolution refusals, usage, topic worktree, `pr` mode, property test (integrate-work-branch AC-1..AC-4, EC-1..EC-4, EC-8..EC-10; render-message-templates EC-3).
- `integrations/specsmd/src/git/commands/integrate-recovery.test.ts` - refused merge, rollback after a failed write, branch not contained after the merge, rerun of an interrupted run (integrate-work-branch AC-5, EC-5, EC-6, EC-7).
- `integrations/specsmd/src/git/commands/status-sources.test.ts` - sources, precedence, `unknown`, `integrated`, warnings, unreadable sources (status-worktree-sources AC-1..AC-4, EC-1..EC-5).
- `integrations/specsmd/src/git/cli.test.ts` - appended unplanned registration tests of `commit` and `integrate` (3 tests, not in the traceability).
- `integrations/specsmd/src/git/test-helpers.ts` - fixture `makeWorkEnv` (intent, topic, bolt and inception worktrees, recorded blocks, hooks, symbolic-link log) and helpers `commitAll`, `headOf`, `porcelain`, `gitBlockOf`, `installHook`, `commitMessage`, `boltMd`, `requirementsMd`.

## Amendments of earlier tests

None. The existing `status.test.ts`, `status-findings.test.ts` and `status-merge-findings.test.ts` pass unchanged against the reference behavior of
the new status (their assertions do not contradict AC-3, AC-4 or EC-1..EC-5); `src/git/test-helpers.ts` only gained exports.

## Stubs

Each body raises the sentinel `NotImplementedError`; the types are real and `npm run typecheck`, `npm run lint` pass.

- `integrations/specsmd/src/git/messages/changes.ts` - `ChangeKind`, `Change`, `ModuleGroup`, `parseNameStatus`, `moduleOf`, `groupByModule`, `renderChangeList`.
- `integrations/specsmd/src/git/messages/diff.ts` - `stagedChanges`, `branchChanges`.
- `integrations/specsmd/src/git/messages/templates.ts` - input types, `renderBoltStageMessage`, `renderBoltCompletionMessage`, `renderIntentStageMessage`, `renderIntegrationMessage`, `renderIntegrationRecordMessage`, `renderPullRequest`, `assertValidMessage`.
- `integrations/specsmd/src/git/commands/commit-paths.ts` - `StagePathsInput`, `stagePaths`, `toPathspec`.
- `integrations/specsmd/src/git/commands/commit.ts` - `createCommitCommand` (options registered, `run` raises the sentinel).
- `integrations/specsmd/src/git/commands/integrate-resolve.ts` - `ResolvedWork`, `ResolvedTopic`, `resolveWorkBranch`, `resolveTopicWorktree`.
- `integrations/specsmd/src/git/commands/integrate.ts` - `createIntegrateCommand(deps)` (options registered, `run` raises the sentinel).
- `integrations/specsmd/src/git/cli.ts` - registers `commit` and `integrate`.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "render-message-templates#AC-1":
    tests:
      - "integrations/specsmd/src/git/messages/changes.test.ts::renderChangeList > render-message-templates AC-1 the list has a line per module and a line per change with its kind"
      - "integrations/specsmd/src/git/messages/changes.test.ts::renderChangeList > render-message-templates AC-1 property: every path of the list appears exactly once under its module and no other path appears"
      - "integrations/specsmd/src/git/messages/diff.test.ts::stagedChanges > render-message-templates AC-1 the staged diff below the pathspecs lists added, modified, deleted and type-changed paths with --no-renames"
      - "integrations/specsmd/src/git/messages/diff.test.ts::stagedChanges > render-message-templates AC-1 a staged path outside the pathspecs is not listed"
      - "integrations/specsmd/src/git/messages/diff.test.ts::stagedChanges > render-message-templates AC-1 a path with a newline is returned byte for byte"
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderBoltStageMessage > render-message-templates AC-1 the subject names the stage, the unit and the bolt and the body lists every path with its kind grouped by module"
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderBoltStageMessage > render-message-templates AC-1 without a summary the body is the change list"
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderBoltStageMessage > render-message-templates AC-1 property: the body contains every path of the list exactly once under its module and no other path"
  "render-message-templates#AC-2":
    tests:
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderBoltCompletionMessage > render-message-templates AC-2 the subject is docs(<unit>): complete bolt <bolt-id> and the body holds the summary and the list"
  "render-message-templates#AC-3":
    tests:
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderIntegrationMessage > render-message-templates AC-3 a bolt integration has the subject merge(<intent-id>): integrate bolt <bolt-id> and the paths grouped by module"
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderIntegrationMessage > render-message-templates AC-3 a stage integration has the subject merge(<intent-id>): integrate stage <stage>"
  "render-message-templates#AC-4":
    tests:
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderPullRequest > render-message-templates AC-4 the title is the integration subject and the body has the sections Summary, Changes per module, Breaking changes and Verification"
  "render-message-templates#AC-5":
    tests:
      - "integrations/specsmd/src/git/messages/templates.test.ts::validation of rendered messages > render-message-templates AC-5 every message of the templates passes validateCommitMessage with the default rules"
      - "integrations/specsmd/src/git/messages/templates.test.ts::validation of rendered messages > render-message-templates AC-5 property: any summary and path list without a forbidden pattern gives messages that pass the default rules"
  "render-message-templates#AC-6":
    tests:
      - "integrations/specsmd/src/git/messages/changes.test.ts::parseNameStatus > render-message-templates AC-6 the -z output is parsed into kinds and paths in the order of the diff"
      - "integrations/specsmd/src/git/messages/changes.test.ts::parseNameStatus > render-message-templates AC-6 an empty output is an empty list"
      - "integrations/specsmd/src/git/messages/changes.test.ts::parseNameStatus > render-message-templates AC-6 a path with spaces, a newline and non-ASCII letters is kept byte for byte"
      - "integrations/specsmd/src/git/messages/changes.test.ts::parseNameStatus > render-message-templates AC-6 the kinds U and X are kept and an unknown letter becomes X"
      - "integrations/specsmd/src/git/messages/changes.test.ts::parseNameStatus > render-message-templates AC-6 property: parsing the -z form of a list returns the same kinds and paths"
      - "integrations/specsmd/src/git/messages/diff.test.ts::branchChanges > render-message-templates AC-6 the changes are those of git diff --name-status topic...branch, without the changes made on the topic since the merge base"
      - "integrations/specsmd/src/git/messages/diff.test.ts::branchChanges > render-message-templates AC-6 the body of the integration message lists exactly the paths of the diff"
      - "integrations/specsmd/src/git/messages/diff.test.ts::branchChanges > render-message-templates AC-6 an unknown branch is reported with its name"
      - "integrations/specsmd/src/git/messages/diff.test.ts::branchChanges > render-message-templates AC-6 identical branches give an empty list"
  "render-message-templates#AC-7":
    tests:
      - "integrations/specsmd/src/git/messages/templates.test.ts::validation of rendered messages > render-message-templates AC-7 a long multi-line summary is contained unchanged in every message"
      - "integrations/specsmd/src/git/messages/templates.test.ts::validation of rendered messages > render-message-templates AC-7 property: the trimmed summary is contained in every message"
  "render-message-templates#EC-1":
    tests:
      - "integrations/specsmd/src/git/messages/changes.test.ts::renderChangeList > render-message-templates EC-1 a path with 'a newline' is quoted on one body line"
      - "integrations/specsmd/src/git/messages/changes.test.ts::renderChangeList > render-message-templates EC-1 a path with 'a carriage return' is quoted on one body line"
      - "integrations/specsmd/src/git/messages/changes.test.ts::renderChangeList > render-message-templates EC-1 a path with 'a tab' is quoted on one body line"
      - "integrations/specsmd/src/git/messages/changes.test.ts::renderChangeList > render-message-templates EC-1 a path with 'an escape' is quoted on one body line"
      - "integrations/specsmd/src/git/messages/changes.test.ts::renderChangeList > render-message-templates EC-1 a path without a control character is not quoted"
      - "integrations/specsmd/src/git/messages/changes.test.ts::renderChangeList > render-message-templates EC-1 property: any path occupies one body line below one module line"
  "render-message-templates#EC-2":
    tests:
      - "integrations/specsmd/src/git/messages/changes.test.ts::moduleOf > render-message-templates EC-2 module of 'a file in the root'"
      - "integrations/specsmd/src/git/messages/changes.test.ts::moduleOf > render-message-templates EC-2 module of 'a file in one directory'"
      - "integrations/specsmd/src/git/messages/changes.test.ts::moduleOf > render-message-templates EC-2 module of 'a file in two directories'"
      - "integrations/specsmd/src/git/messages/changes.test.ts::moduleOf > render-message-templates EC-2 module of 'a file in four directories'"
      - "integrations/specsmd/src/git/messages/changes.test.ts::moduleOf > render-message-templates EC-2 module of 'a path with a space in a directory'"
      - "integrations/specsmd/src/git/messages/changes.test.ts::groupByModule > render-message-templates EC-2 modules are sorted by name and changes keep the order of the diff inside a module"
      - "integrations/specsmd/src/git/messages/changes.test.ts::groupByModule > render-message-templates EC-2 no changes give no groups"
  "render-message-templates#EC-3":
    tests:
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate of a bolt > render-message-templates EC-3 a summary that breaks the commit rules is refused with exit 3 before anything is merged"
      - "integrations/specsmd/src/git/messages/templates.test.ts::assertValidMessage > render-message-templates EC-3 'a summary that matches a forbidden pa…' is refused with exit 3 and every problem of validateCommitMessage"
      - "integrations/specsmd/src/git/messages/templates.test.ts::assertValidMessage > render-message-templates EC-3 'a type that is missing from commit.ty…' is refused with exit 3 and every problem of validateCommitMessage"
      - "integrations/specsmd/src/git/messages/templates.test.ts::assertValidMessage > render-message-templates EC-3 'an empty body with commit.body_requir…' is refused with exit 3 and every problem of validateCommitMessage"
      - "integrations/specsmd/src/git/messages/templates.test.ts::assertValidMessage > render-message-templates EC-3 'several problems at once' is refused with exit 3 and every problem of validateCommitMessage"
      - "integrations/specsmd/src/git/messages/templates.test.ts::assertValidMessage > render-message-templates EC-3 a valid message is returned unchanged"
  "render-message-templates#EC-4":
    tests:
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderIntentStageMessage > render-message-templates EC-4 the 'inception' stage commit has the subject docs(<intent-id>): record stage <stage>"
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderIntentStageMessage > render-message-templates EC-4 the 'operations' stage commit has the subject docs(<intent-id>): record stage <stage>"
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderIntentStageMessage > render-message-templates EC-4 the change kinds A, M, D and T are listed as given"
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderIntegrationMessage > render-message-templates EC-4 the integration record has the subject docs(<unit>): record integration of bolt <bolt-id>"
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderIntegrationMessage > render-message-templates EC-4 the integration record of a stage has the subject docs(<intent-id>): record integration of stage <stage>"
  "render-message-templates#EC-5":
    tests:
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderPullRequest > render-message-templates EC-5 a pull request without breaking changes or verification steps has the sections with None."
      - "integrations/specsmd/src/git/messages/templates.test.ts::renderPullRequest > render-message-templates EC-5 the sections with entries do not contain None."
  "commit-stage-artifacts#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of a bolt stage > commit-stage-artifacts AC-1 the recorded branch with changes in the stage paths gets one commit with the rendered message and only those paths"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of a bolt stage > commit-stage-artifacts AC-1 the text output names the commit and every committed path"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of an inception or operations stage > commit-stage-artifacts AC-1 the inception stage commits the intent directory with the message docs(<intent-id>): record stage inception"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of an inception or operations stage > commit-stage-artifacts AC-1 the operations stage commits the intent directory on the recorded operations branch"
  "commit-stage-artifacts#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts AC-2 a protected branch is refused with exit 3 and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts AC-2 a branch other than the recorded one is refused with exit 3 naming both and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of an inception or operations stage > commit-stage-artifacts AC-2 the operations stage on the inception branch is refused with exit 3"
  "commit-stage-artifacts#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts AC-3 no changes in the stage paths exit 3 with nothing to commit even if other files changed"
  "commit-stage-artifacts#AC-4":
    tests:
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of a bolt stage > commit-stage-artifacts AC-4 changes outside the stage paths stay uncommitted and are listed as a warning"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of a bolt stage > commit-stage-artifacts AC-4 without changes outside the stage paths the warnings are empty"
  "commit-stage-artifacts#EC-1":
    tests:
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-1 'a detached HEAD' is refused with exit 3 naming the cause and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-1 'an unknown bolt' is refused with exit 3 naming the cause and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-1 'a bolt of another intent' is refused with exit 3 naming the cause and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-1 'a bolt without a recorded branch' is refused with exit 3 naming the cause and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-1 'an inception stage without a recorded…' is refused with exit 3 naming the cause and nothing is committed"
  "commit-stage-artifacts#EC-2":
    tests:
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-2 'a stage other than inception and oper…' exits 2 and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-2 'a stage that is not a slug' exits 2 and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-2 'an empty summary' exits 2 and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-2 'a missing summary' exits 2 and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-2 'a missing stage' exits 2 and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-2 'a missing intent' exits 2 and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-2 'an intent that is not an id' exits 2 and nothing is committed"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-2 'a bolt that is not an id' exits 2 and nothing is committed"
  "commit-stage-artifacts#EC-3":
    tests:
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-3 'a summary that matches a forbidden pa…' exits 3 with the problems and leaves the index and the history unchanged"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-3 'a type that commit.types does not all…' exits 3 with the problems and leaves the index and the history unchanged"
  "commit-stage-artifacts#EC-4":
    tests:
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of a bolt stage > commit-stage-artifacts EC-4 a file staged outside the stage paths is not committed, stays staged and is listed in the warning"
  "commit-stage-artifacts#EC-5":
    tests:
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::toPathspec > commit-stage-artifacts EC-5 'a file' becomes a top-relative glob pathspec"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::toPathspec > commit-stage-artifacts EC-5 'a glob' becomes a top-relative glob pathspec"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::toPathspec > commit-stage-artifacts EC-5 'a directory' becomes a top-relative glob pathspec"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::toPathspec > commit-stage-artifacts EC-5 'a name with two dots inside a segment' becomes a top-relative glob pathspec"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::toPathspec > commit-stage-artifacts EC-5 'an absolute path' is refused with exit 3 naming the entry"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::toPathspec > commit-stage-artifacts EC-5 'a parent segment in the middle' is refused with exit 3 naming the entry"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::toPathspec > commit-stage-artifacts EC-5 'a leading parent segment' is refused with exit 3 naming the entry"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::toPathspec > commit-stage-artifacts EC-5 'a trailing parent segment' is refused with exit 3 naming the entry"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::toPathspec > commit-stage-artifacts EC-5 'a leading colon' is refused with exit 3 naming the entry"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::toPathspec > commit-stage-artifacts EC-5 'a leading dash' is refused with exit 3 naming the entry"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::toPathspec > commit-stage-artifacts EC-5 'a NUL character' is refused with exit 3 naming the entry"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-5 an owned_paths entry with 'an absolute path' exits 3 naming the entry and stages nothing"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-5 an owned_paths entry with 'a parent segment' exits 3 naming the entry and stages nothing"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-5 an owned_paths entry with 'a magic prefix' exits 3 naming the entry and stages nothing"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-5 an owned_paths entry with 'a leading dash' exits 3 naming the entry and stages nothing"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit refusals > commit-stage-artifacts EC-5 an owned_paths entry with 'a NUL character' exits 3 naming the entry and stages nothing"
  "commit-stage-artifacts#EC-6":
    tests:
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::stagePaths > commit-stage-artifacts EC-6 a construction stage has the bolt directory, the owned_paths and the unit directory"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::stagePaths > commit-stage-artifacts EC-6 the stage complete adds the requirements.md of the intent"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::stagePaths > commit-stage-artifacts EC-6 a bolt without owned_paths has the bolt directory and the unit directory"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::stagePaths > commit-stage-artifacts EC-6 the 'inception' stage has the directory of the intent"
      - "integrations/specsmd/src/git/commands/commit-paths.test.ts::stagePaths > commit-stage-artifacts EC-6 the 'operations' stage has the directory of the intent"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of a bolt stage > commit-stage-artifacts EC-6 a construction stage includes the unit directory and not the requirements.md of the intent"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of a bolt stage > commit-stage-artifacts EC-6 the stage complete renders the completion message and adds the requirements.md of the intent"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of a bolt stage > commit-stage-artifacts EC-6 an owned_paths entry that matches no file does not prevent the commit of the other stage paths"
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of a bolt stage > commit-stage-artifacts EC-6 the owned_paths entries select the files of a glob"
  "commit-stage-artifacts#EC-7":
    tests:
      - "integrations/specsmd/src/git/commands/commit.test.ts::commit of a bolt stage > commit-stage-artifacts EC-7 the committed message equals the rendered message byte for byte, comment lines included"
  "integrate-work-branch#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate of a bolt > integrate-work-branch AC-1 merges the bolt branch with --no-ff in the topic worktree, records integrated_commit, removes the worktree and deletes the branch"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate of a bolt > integrate-work-branch AC-1 the merge message is the rendered integration message with the paths of the branch diff grouped by module"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate of a bolt > integrate-work-branch AC-1 the text output names the merge commit and the removed branch"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate with an Orca worktree > integrate-work-branch AC-1 a worktree recorded with the provider git is removed by git although the configuration says orca"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate with an Orca worktree > integrate-work-branch AC-1 a worktree recorded with the provider orca is removed by Orca although the configuration says git"
  "integrate-work-branch#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate conflicts > integrate-work-branch AC-2 a merge conflict aborts the merge, leaves the topic worktree clean on the pre-merge commit and exits 6 listing the files"
  "integrate-work-branch#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch AC-3 'an untracked file in the work worktree' exits 3 and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch AC-3 'a modified file in the work worktree' exits 3 and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch AC-3 'a modified file in the topic worktree' exits 3 and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch AC-3 'a staged file in the topic worktree' exits 3 and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch AC-3 property: any dirty work worktree or topic worktree leaves HEAD of the topic and the work branch unchanged"
  "integrate-work-branch#AC-4":
    tests:
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate with bolt_integration pr > integrate-work-branch AC-4 prepares the title and body of an MR/PR to the topic branch without merging or writing anything"
  "integrate-work-branch#AC-5":
    tests:
      - "integrations/specsmd/src/git/commands/integrate-recovery.test.ts::a branch that is not contained after the merge > integrate-work-branch AC-5 a branch that the topic does not contain after the merge is not removed and the run exits 1"
  "integrate-work-branch#EC-1":
    tests:
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch EC-1 'both --stage and --bolt' exits 2 and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch EC-1 'neither --stage nor --bolt' exits 2 and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch EC-1 'a stage other than inception and oper…' exits 2 and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch EC-1 'an intent that is not an id' exits 2 and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch EC-1 'a bolt that is not an id' exits 2 and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch EC-1 'a missing intent' exits 2 and nothing is merged"
  "integrate-work-branch#EC-2":
    tests:
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate of a bolt > integrate-work-branch EC-2 a bolt without a recorded git block is found through the branch name built from the ids and removed by the git provider"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch EC-2 'a work branch that does not exist' exits 3 naming the cause and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch EC-2 'a work branch without a worktree' exits 3 naming the cause and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch EC-2 'a bolt of another intent' exits 3 naming the cause and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch EC-2 'an intent that is unknown' exits 3 naming the cause and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch EC-2 'an inception branch that does not exi…' exits 3 naming the cause and nothing is merged"
  "integrate-work-branch#EC-3":
    tests:
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate and the topic worktree > integrate-work-branch EC-3 the merge runs in the registered topic worktree whatever the current directory is"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate and the topic worktree > integrate-work-branch EC-3 a recorded topic worktree that is no longer registered exits 3 and nothing is merged"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate and the topic worktree > integrate-work-branch EC-3 a recorded topic worktree that has another branch checked out exits 3 and nothing is merged"
  "integrate-work-branch#EC-4":
    tests:
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch EC-4 a branch without changes against the topic exits 3 with nothing to integrate and removes nothing"
  "integrate-work-branch#EC-5":
    tests:
      - "integrations/specsmd/src/git/commands/integrate-recovery.test.ts::a merge that git refuses > integrate-work-branch EC-5 a hook that refuses the message aborts the started merge, leaves the topic worktree clean on the pre-merge commit and exits 3 with the git output"
  "integrate-work-branch#EC-6":
    tests:
      - "integrations/specsmd/src/git/commands/integrate-recovery.test.ts::a failed write after the merge > integrate-work-branch EC-6 when 'the record commit is refused by a hook' the topic worktree is reset to the pre-merge commit, the branch and worktree are kept and the run exits 1 with the cause"
      - "integrations/specsmd/src/git/commands/integrate-recovery.test.ts::a failed write after the merge > integrate-work-branch EC-6 when 'the git event cannot be written becau…' the topic worktree is reset to the pre-merge commit, the branch and worktree are kept and the run exits 1 with the cause"
  "integrate-work-branch#EC-7":
    tests:
      - "integrations/specsmd/src/git/commands/integrate-recovery.test.ts::the rerun of an interrupted run > integrate-work-branch EC-7 a recorded integrated_commit that the topic contains and a work branch that is still present give only the removal and the deletion and exit 0"
      - "integrations/specsmd/src/git/commands/integrate-recovery.test.ts::the rerun of an interrupted run > integrate-work-branch EC-7 a recorded integrated_commit and a work branch that is gone exit 3 with already integrated"
  "integrate-work-branch#EC-8":
    tests:
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate with an Orca worktree > integrate-work-branch EC-8 the removal through Orca deletes the branch itself, no branch deletion follows and the run exits 0"
  "integrate-work-branch#EC-9":
    tests:
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate of a bolt > integrate-work-branch EC-9 the bolt record is one commit after the merge with bolt.md and the construction log and a git event"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate of a stage > integrate-work-branch EC-9 the inception stage record holds inception_integrated_commit and a stage-integrated event in one commit after the merge"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate of a stage > integrate-work-branch EC-9 the operations stage is found through the branch name built from the topic, the stage and the intent"
  "integrate-work-branch#EC-10":
    tests:
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate of a bolt > integrate-work-branch EC-10 --summary is part of the merge message"
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate with bolt_integration pr > integrate-work-branch EC-10 the text output holds the title and the body and without options the sections contain None."
      - "integrations/specsmd/src/git/commands/integrate.test.ts::integrate with bolt_integration pr > integrate-work-branch EC-10 a dirty work worktree is refused with exit 3 also in the pr mode"
  "status-worktree-sources#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status sources > status-worktree-sources AC-1 every bolt and stage work branch with an uncommitted git block in its own worktree is listed from the topic worktree"
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status sources > status-worktree-sources AC-1 the text output has a line per work branch with its state, provider, branch and worktree"
  "status-worktree-sources#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status sources > status-worktree-sources AC-2 a work branch whose bolt.md has no git.branch anywhere is still reported with the worktree found through git worktree list"
  "status-worktree-sources#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status unknown > status-worktree-sources AC-3 a recorded branch for which git rev-list fails has the state unknown with a warning naming the branch, not unmerged"
  "status-worktree-sources#AC-4":
    tests:
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status sources > status-worktree-sources AC-4 a bolt integrated by aidlc-git integrate is integrated by its recorded integrated_commit, a branch contained by ancestry alone is not"
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status sources > status-worktree-sources AC-4 a recorded integrated_commit decides although the work branch is still present and not merged"
  "status-worktree-sources#EC-1":
    tests:
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status unknown > status-worktree-sources EC-1 a missing remote base makes the topic entry unknown with a warning naming the target, never unmerged"
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status unknown > status-worktree-sources EC-1 a missing topic branch makes a stage entry unknown with a warning naming the topic branch"
  "status-worktree-sources#EC-2":
    tests:
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status merge state of a stage > status-worktree-sources EC-2 a branch without own commits whose start commit was merged into another branch that reached the topic is unmerged, not integrated"
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status merge state of a stage > status-worktree-sources EC-2 a stage entry with a recorded <stage>_integrated_commit is integrated"
  "status-worktree-sources#EC-3":
    tests:
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status record precedence > status-worktree-sources EC-3 the record of the current tree wins over the record of a worktree and over the tip"
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status record precedence > status-worktree-sources EC-3 the record of a worktree wins over the record of the branch tip"
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status record precedence > status-worktree-sources EC-3 a non-null integrated_commit of any source counts although the record of the current tree has none"
  "status-worktree-sources#EC-4":
    tests:
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status unreadable sources > status-worktree-sources EC-4 a bolt.md that cannot be parsed in a worktree gives a warning naming the worktree and the other bolts are still reported"
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status unreadable sources > status-worktree-sources EC-4 a bolt.md that cannot be parsed at a branch tip gives a warning naming the branch and the other bolts are still reported"
  "status-worktree-sources#EC-5":
    tests:
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status unknown > status-worktree-sources EC-5 the warnings of the JSON result are strings and all of them are also written to stderr"
      - "integrations/specsmd/src/git/commands/status-sources.test.ts::status unknown > status-worktree-sources EC-5 a status without problems has an empty warnings array and writes no warning"
properties:
  - { ref: "integrate-work-branch#AC-3", test: "integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch AC-3 property: any dirty work worktree or topic worktree leaves HEAD of the topic and the work branch unchanged" }
  - { ref: "render-message-templates#AC-6", test: "integrations/specsmd/src/git/messages/changes.test.ts::parseNameStatus > render-message-templates AC-6 property: parsing the -z form of a list returns the same kinds and paths" }
  - { ref: "render-message-templates#EC-1", test: "integrations/specsmd/src/git/messages/changes.test.ts::renderChangeList > render-message-templates EC-1 property: any path occupies one body line below one module line" }
  - { ref: "render-message-templates#AC-1", test: "integrations/specsmd/src/git/messages/changes.test.ts::renderChangeList > render-message-templates AC-1 property: every path of the list appears exactly once under its module and no other path appears" }
  - { ref: "render-message-templates#AC-1", test: "integrations/specsmd/src/git/messages/templates.test.ts::renderBoltStageMessage > render-message-templates AC-1 property: the body contains every path of the list exactly once under its module and no other path" }
  - { ref: "render-message-templates#AC-5", test: "integrations/specsmd/src/git/messages/templates.test.ts::validation of rendered messages > render-message-templates AC-5 property: any summary and path list without a forbidden pattern gives messages that pass the default rules" }
  - { ref: "render-message-templates#AC-7", test: "integrations/specsmd/src/git/messages/templates.test.ts::validation of rendered messages > render-message-templates AC-7 property: the trimmed summary is contained in every message" }
extensions:
  "f-1d7d009602e0": { tests: ["integrations/specsmd/src/git/commands/integrate-findings.test.ts::integrate of the inception stage after topic start > integrate-work-branch AC-1 f-1d7d009602e0 the inception stage is integrated from the topic worktree when the git block exists only in the inception worktree"], epoch: 2 }
  "f-b3b5d0e3b82b": { tests: ["integrations/specsmd/src/git/commands/integrate-findings.test.ts::integrate of the inception stage after topic start > integrate-work-branch EC-9 f-b3b5d0e3b82b the inception stage record is written to the topic when only the inception worktree holds requirements.md"], epoch: 2 }
  "f-767af015f5c8": { tests: ["integrations/specsmd/src/git/commands/integrate-findings.test.ts::integrate of the operations stage with its own provider > integrate-work-branch AC-1 f-767af015f5c8 an operations worktree recorded with provider git is removed by git although the topic provider is orca"], epoch: 2 }
  "f-8cf8aa0f22cb": { tests: ["integrations/specsmd/src/git/commands/status-findings-sources.test.ts::status of an intent absent from the current tree > status-worktree-sources AC-1 f-8cf8aa0f22cb status from the topic worktree lists the inception work branch when the intent directory exists only in the inception worktree"], epoch: 4 }
  "f-acd95368de47": { tests: ["integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::integrate refuses a work branch that is the topic or a protected branch > integrate-work-branch AC-1 f-acd95368de47 a recorded inception branch equal to the topic branch is refused with exit 3 and the topic branch and worktree are kept", "integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::integrate refuses a work branch that is the topic or a protected branch > integrate-work-branch AC-1 f-acd95368de47 a recorded inception branch equal to a protected branch is refused with exit 3 and the protected branch and its worktree are kept", "integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::integrate refuses a work branch that is the topic or a protected branch > integrate-work-branch AC-1 f-acd95368de47 a bolt.md git.branch equal to the topic branch is refused with exit 3 and the topic branch and worktree are kept"], epoch: 5 }
  "f-39bbec72936b": { tests: ["integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::integrate in pr mode checks the MR/PR sections against the forbidden patterns > render-message-templates AC-5 f-39bbec72936b a --verification text matching Generated with is refused with exit 3 and nothing is returned as title or body", "integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::integrate in pr mode checks the MR/PR sections against the forbidden patterns > render-message-templates AC-5 f-39bbec72936b a --breaking text matching Generated by is refused with exit 3 and nothing is returned as title or body", "integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::integrate in pr mode checks the MR/PR sections against the forbidden patterns > render-message-templates AC-5 f-39bbec72936b a --verification text matching Co-Authored-By is refused with exit 3 and nothing is returned as title or body"], epoch: 5 }
  "f-3874bba9822b": { tests: ["integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::rerun over an integrated_commit that is not committed on the topic > integrate-work-branch EC-7 f-3874bba9822b the rerun does not remove the work branch while the record is only a working-tree change of the topic", "integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::rerun over an integrated_commit that is not committed on the topic > integrate-work-branch EC-7 f-3874bba9822b the rerun does not report success with record_commit null while the topic tip lacks the record"], epoch: 5 }
```

## Properties

- `integrate-work-branch#AC-3`: any dirty work worktree or topic worktree leaves HEAD of the topic and the work branch unchanged - `integrations/specsmd/src/git/commands/integrate.test.ts::integrate refusals > integrate-work-branch AC-3 property: any dirty work worktree or topic worktree leaves HEAD of the topic and the work branch unchanged`
- `render-message-templates#AC-6`: parsing the -z form of a list returns the same kinds and paths - `integrations/specsmd/src/git/messages/changes.test.ts::parseNameStatus > render-message-templates AC-6 property: parsing the -z form of a list returns the same kinds and paths`
- `render-message-templates#EC-1`: any path occupies one body line below one module line - `integrations/specsmd/src/git/messages/changes.test.ts::renderChangeList > render-message-templates EC-1 property: any path occupies one body line below one module line`
- `render-message-templates#AC-1`: every path of the list appears exactly once under its module and no other path appears - `integrations/specsmd/src/git/messages/changes.test.ts::renderChangeList > render-message-templates AC-1 property: every path of the list appears exactly once under its module and no other path appears`
- `render-message-templates#AC-1`: the body contains every path of the list exactly once under its module and no other path - `integrations/specsmd/src/git/messages/templates.test.ts::renderBoltStageMessage > render-message-templates AC-1 property: the body contains every path of the list exactly once under its module and no other path`
- `render-message-templates#AC-5`: any summary and path list without a forbidden pattern gives messages that pass the default rules - `integrations/specsmd/src/git/messages/templates.test.ts::validation of rendered messages > render-message-templates AC-5 property: any summary and path list without a forbidden pattern gives messages that pass the default rules`
- `render-message-templates#AC-7`: the trimmed summary is contained in every message - `integrations/specsmd/src/git/messages/templates.test.ts::validation of rendered messages > render-message-templates AC-7 property: the trimmed summary is contained in every message`

Generators: lists of changes with kinds A, M, D, T and paths of lowercase segments (`fc.stringMatching`) or arbitrary printable strings without NUL
or forbidden patterns; strings drawn from an alphabet with `\n`, `\r`, `\t` and escape; dirty states (untracked, modified, staged) of the work and topic worktrees
(at least one dirty). Each property test runs a concrete example before `fc.assert`.

## Manual Criteria

None. Orca is covered by `FakeOrca`; the removal through the real Orca runtime (`orca worktree rm` deleting the branch) is left to the smoke run of the human at CP-C, as the plan states.

## Extensions

- `f-1d7d009602e0` (epoch 2): integrate --stage inception cannot run in the flow that topic start leaves - `integrations/specsmd/src/git/commands/integrate-findings.test.ts::integrate of the inception stage after topic start > integrate-work-branch AC-1 f-1d7d009602e0 the inception stage is integrated from the topic worktree when the git block exists only in the inception worktree`
- `f-b3b5d0e3b82b` (epoch 2): Stage integration of inception cannot run from any tree in the real layout - `integrations/specsmd/src/git/commands/integrate-findings.test.ts::integrate of the inception stage after topic start > integrate-work-branch EC-9 f-b3b5d0e3b82b the inception stage record is written to the topic when only the inception worktree holds requirements.md`
- `f-767af015f5c8` (epoch 2): Operations worktree removed by the topic provider, not its own - `integrations/specsmd/src/git/commands/integrate-findings.test.ts::integrate of the operations stage with its own provider > integrate-work-branch AC-1 f-767af015f5c8 an operations worktree recorded with provider git is removed by git although the topic provider is orca`
- `f-8cf8aa0f22cb` (epoch 4): status --intent from the topic worktree refuses an intent whose directory exists only in the inception worktree - `integrations/specsmd/src/git/commands/status-findings-sources.test.ts::status of an intent absent from the current tree > status-worktree-sources AC-1 f-8cf8aa0f22cb status from the topic worktree lists the inception work branch when the intent directory exists only in the inception worktree`
- `f-acd95368de47` (epoch 5): integrate removes and deletes the topic or a protected branch named as work branch - `integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::integrate refuses a work branch that is the topic or a protected branch > integrate-work-branch AC-1 f-acd95368de47 a recorded inception branch equal to the topic branch is refused with exit 3 and the topic branch and worktree are kept`, `integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::integrate refuses a work branch that is the topic or a protected branch > integrate-work-branch AC-1 f-acd95368de47 a recorded inception branch equal to a protected branch is refused with exit 3 and the protected branch and its worktree are kept`, `integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::integrate refuses a work branch that is the topic or a protected branch > integrate-work-branch AC-1 f-acd95368de47 a bolt.md git.branch equal to the topic branch is refused with exit 3 and the topic branch and worktree are kept`
- `f-39bbec72936b` (epoch 5): MR/PR sections of integrate in pr mode are not checked against forbidden_patterns - `integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::integrate in pr mode checks the MR/PR sections against the forbidden patterns > render-message-templates AC-5 f-39bbec72936b a --verification text matching Generated with is refused with exit 3 and nothing is returned as title or body`, `integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::integrate in pr mode checks the MR/PR sections against the forbidden patterns > render-message-templates AC-5 f-39bbec72936b a --breaking text matching Generated by is refused with exit 3 and nothing is returned as title or body`, `integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::integrate in pr mode checks the MR/PR sections against the forbidden patterns > render-message-templates AC-5 f-39bbec72936b a --verification text matching Co-Authored-By is refused with exit 3 and nothing is returned as title or body`
- `f-3874bba9822b` (epoch 5): Rerun treats an uncommitted integrated_commit as a finished record - `integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::rerun over an integrated_commit that is not committed on the topic > integrate-work-branch EC-7 f-3874bba9822b the rerun does not remove the work branch while the record is only a working-tree change of the topic`, `integrations/specsmd/src/git/commands/integrate-extra-findings.test.ts::rerun over an integrated_commit that is not committed on the topic > integrate-work-branch EC-7 f-3874bba9822b the rerun does not report success with record_commit null while the topic tip lacks the record`
