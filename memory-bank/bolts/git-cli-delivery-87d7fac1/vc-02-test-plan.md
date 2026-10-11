---
stage: test
bolt: git-cli-delivery-87d7fac1
created: 2026-10-11T00:30:00Z
---

# Test Plan - git-cli

## Summary

306 planned tests in 12 test files (11 new, 1 extended: `config/config.test.ts`), 9 fast-check property tests, 0 manual criteria. All 39 criteria of
`vc-01-plan.md` are covered (finish-intent-gate AC-1..4, EC-1..8; prepare-and-publish-pr AC-1..4, EC-1..5; release-and-hotfix-flow
AC-1..4, EC-1..5; init-git-config AC-1..4, EC-1..3; follow-up-integrate-guard AC-1; follow-up-worktree-root AC-1). The plan lists
`src/git/cli.test.ts` for the registration; those tests pass against the stubs by construction (the registration in `cli.ts` is part of
the stub change), so 15 registration tests in `cli.test.ts`, 5 regression tests in `config/config.test.ts` (values of `worktree_root`
that `loadGitConfig` already accepts) and 1 regression test in `integrate-delivery-findings.test.ts` (a recorded branch equal to the built name) are
unplanned and are not in the traceability block. Parameterized cases use `it.each` with a `label` field or a `%s` value; the names below are as the runner reports them.

Tests use temporary repositories with real git and a bare local remote (`makeDeliveryEnv`: `origin` with `main` and `dev`, the topic worktree
`feature/demo` cut from `origin/dev`, git provider), `FakeOrca` (the real `orca` and `gh` are never started) and a fake `pr_tool` (`makeFakePrTool`:
an executable that appends `{ argv, cwd }` as one JSON line to a log file and exits with a chosen code, configured through `pr_tool` of the written
`memory-bank/git.yaml`). There is no network. Prepared MR/PR files of the `publish` tests are written by hand (`mergeRequestText`), so those tests do not depend
on `pr prepare`, `release finish` or `hotfix finish`. Failures that cannot be provoked by the repository alone are provoked with a broken remote (`breakRemote`),
a tracked regular file where a directory is needed (failed file write of `finish`), a dangling symbolic link at `memory-bank/git.yaml` (the exclusive create of
`config init`) and a branch pushed with unrelated history (rejected push). The clock is injected through `GitCliDeps.now`.

Red run (against the stubs and the unchanged `integrate`/`config`): 306 of 306 planned tests fail; the 13 `follow-up-integrate-guard`
tests and the `follow-up-worktree-root` loader tests fail on an assertion against the current code (`integrate` exits 0 and merges the foreign branch; `loadGitConfig` resolves),
all others on an assertion about the exit code or the sentinel `NotImplementedError` (`internal error: NotImplementedError`, exit 1). No test crashes in its setup.
Unlike the previous bolt, no throwaway reference implementation was run against these tests.

## Interface choices

Fixed by the tests because the stories leave them open. The implementation follows them; a change needs the tests and this list to change together.

General
- Result data are under `result` of the `--json` object; a refusal (exit 3) has `ok: false` and `problems: string[]` at top level; `intent finish` adds `failures` at top level next to `problems`.
- Every `file` and `files` value of a result and every `--body-file` argument is an absolute path (of the file in the worktree of the source branch).
- MR/PR files are written, never committed, and never staged. A refused run writes nothing and leaves refs, worktrees and an existing file as they were.
- Exit codes: usage and invalid names 2; refusals 3; failing `git fetch` 5; configuration 7; a failing push, a failing or missing `pr_tool` and a failed file write (after the rollback of the tag) 1.
- Command tree: `intent finish <intent-id>`, `pr prepare --intent`, `publish`, `release start|finish`, `hotfix start|finish`, `config init`; `--no-fetch` exists on `intent finish`, `pr prepare`, `release finish`, `hotfix finish` only.

MR/PR file (`finish/pull-request-file.ts`)
- Layout: `---\n<yaml header>---\n\n<body>`: a frontmatter with keys in the order `schema: aidlc-merge-request/v1`, `source`, `target`, `title`, optional `tag`, one empty line, then the body verbatim. `readMergeRequestFile` removes the one empty line and returns the rest as `body`; a missing file or another `schema` is a refusal (exit 3, message names the path or `schema`).
- `mergeRequestPath` takes `{ kind: "topic", intent }`, `{ kind: "release", version, target }` or `{ kind: "hotfix", name, target }` and returns a path relative to the work tree root: `memory-bank/intents/<intent>/merge-request.md`, `memory-bank/releases/<version>/to-<target>.md`, `memory-bank/hotfixes/<name>/to-<target>.md`.
- `composeMergeRequest({ scope, source, target, summary?, breaking, verification, changes })` returns `{ title, body }`; title `merge(<scope>): merge <source> into <target>`; body sections `## Summary`, `## Changes per module`, `## Breaking changes`, `## Verification` separated by one empty line, the whole body ends with one `\n`; without a summary the Summary text is `Merge <source> into <target>.`; the change list is `renderChangeList(changes)`; breaking and verification entries are `- <text>` lines; an empty section is `None.`
- `writeMergeRequestFile(absolutePath, file)` creates the directories and replaces an existing file atomically.

`intent finish` / `pr prepare`
- Results: `intent finish` `{ intent, topic, base, file, title, warnings }` (exactly these keys), `pr prepare` the same plus `body`; `base` is `base_branch` of the configuration (`dev`); text output names the file (and, for `pr prepare`, the title).
- The changes of the file are `git diff --name-status <remote>/<base>...HEAD` of the topic worktree; the file target is the base branch, the source the recorded topic.
- Failure shape: `{ check, message, path?, line?, pattern?, branch?, bolt?, unit? }` with `check` one of `bolt` (bolt not complete, `bolt` = id), `unit` (unit not complete, `unit` = slug), `integration` (bolt without an integrated commit in `HEAD`, `bolt` = id; recorded inception/operations stage without its integrated commit, `branch` = the recorded branch), `branch` (unmerged work branch, `branch` = its name, for a remote-tracking branch `origin/<name>`), `docs` (`path` = the changed file without counterpart), `pattern` (`path`, `line`, `pattern`). `problems` has one string per failure and names the id, slug, branch, path (`<path>:<line>` for a pattern) and the pattern.
- An intent without any bolt is refused with a problem that contains `no bolt`. A legacy bolt (no `git:` block) with status `complete` passes and its id appears in `warnings`.
- The pattern list is `commit.forbidden_patterns`; `ALLOWED_PATHS` is exactly `.claude/`, `.specsmd/`, `memory-bank/`, `CLAUDE.md`, `CLAUDE.local.md`, matched from the repository root only (`src/.claude/x`, `docs/CLAUDE.md`, `.claudex/x`, `CLAUDE.md.bak` are scanned). `scanForbiddenPatterns(diffText, patterns)` reads the text of `git diff -U0`: added lines of the hunks only, line numbers from the `+start,count` of the hunk header; one failure per matching pattern and line. `checkDocsMirror(changes)` takes `{ kind, path }` entries and returns one `docs` failure per changed path without its counterpart (`docs/en/<p>` and `docs/ru/<p>`, `README.md` and `README.ru.md`), the message names both paths.
- `intent finish` with a forbidden pattern in `--summary`, `--breaking` or `--verification` is refused (exit 3, validation by `assertValidMessage`) and leaves an existing file unchanged. A current branch other than the recorded topic names both branches in stderr; a detached `HEAD` is named as detached; a legacy intent is named as legacy; a missing `<remote>/<base>` names the ref.
- `checkBolts`, `checkWorkBranches` and `runFinishChecks` are exported by the stub with the input `{ root, config, intent, base }` and the report `{ failures, warnings }`; the tests reach them through the command only, so their signatures may change.

`publish`
- Exactly one of `--intent`, `--release`, `--hotfix` (otherwise exit 2 and stderr names the three options). The command runs from any worktree of the repository; the source is found in `git worktree list`; the prepared files are read from the worktree of the source.
- Text output without `--confirm`: one command per line, in the execution order, quoted by `formatCommand`; `--confirm` runs them and its text output is not asserted. JSON `result`: `{ confirmed, pushed, commands: string[][], source, tag?, merge_requests: [{ target, title, file }] }`; `pushed` is `true` only after `--confirm` pushed; `tag` is absent for a topic; `merge_requests` are in the order main, then the base branch for a release and a hotfix.
- Plan steps (`buildPublishPlan({ remote, prTool, source, tag?, mergeRequests: [{ target, title, body, file }] })` returns `{ kind: "push-branch" | "push-tag" | "merge-request", argv, target? }[]`): `git push <remote> refs/heads/<source>:refs/heads/<source>`, `git push <remote> refs/tags/<tag>`, then `<pr_tool> pr create --base <target> --head <source> --title <title> --body-file <file>`; for a `pr_tool` whose basename is `glab`: `<pr_tool> mr create --target-branch <target> --source-branch <source> --title <title> --description <body>` (`body` = the text after the frontmatter).
- `formatCommand`: elements that consist of `[A-Za-z0-9_@%+=:,./-]` stay as they are, every other element (and the empty one) is wrapped in single quotes with `'` written as `'\''`; elements are joined by one space.
- Failure messages (exit 1) contain the failing command as `formatCommand` prints it and the commands that were already done. Missing prepared file: exit 3 with `pr prepare`, `release finish` or `hotfix finish` in the message; a release or hotfix without its local tag: exit 3 with `release finish` / `hotfix finish`; a source named by `protected_branches`: exit 3 with `protected`; a source without a registered worktree: exit 3 with `worktree`.
- `--confirm` does not fetch; the dry run does not fetch either.

`release` / `hotfix`
- `start` results `{ kind, branch, worktree, provider, base_commit }` (exactly these keys); the text output contains provider, branch, worktree and base commit. The worktree of the git provider is `<worktree_root>/<branch with / as ->`. The base is `<remote>/<base_branch>` for a release and `<remote>/main` for a hotfix; the Orca call is `{ name: <branch>, baseBranch: <base> }`. The fetch precedes every check (a remote-tracking branch that is gone on the remote does not block the name).
- Invalid SemVer (`1.2`, `v1.2.0`, `01.2.3`, `1.2.0-rc.1`, empty) exit 3 with the quoted value in stderr (`"<value>"`); a missing `--version` or `--name`, an invalid hotfix name (`Bad_Name`, `a/b`, `001-login`, `-login`, empty) exit 2.
- `finish` results `{ kind, branch, tag, files: [to-main, to-<base>], merge_requests: [{ target, title, file }] }` (exactly these keys); tag `v<version>` annotated with the subject `release <version>` / `hotfix <version>`; titles `merge(release-<version>): merge release/<version> into <target>` / `merge(hotfix-<name>): merge hotfix/<name> into <target>`; each file has `tag` and its changes are taken against `<remote>/<target>`. A failed file write exits 1 with `memory-bank/releases` (`hotfixes`) and the tag in stderr and the tag is gone.
- `finish` without `--version` (release) or `--name` (hotfix) works only in the worktree of that branch; with them it finds the worktree in `git worktree list`; hotfix `--version` is required.

`config init`
- Options as in the story; `--commit-type`, `--forbidden-pattern` repeatable and replacing the default lists; an invalid value exits 2 with the option and the value in stderr (an empty value of `--commit-type`, `--forbidden-pattern`, `--style` too); nothing is created, not even `memory-bank/`, on a refusal. An existing path (file, invalid file, dangling symbolic link) exits 3 and stays as it was; `problems` names `memory-bank/git.yaml`.
- File: header `# EN:` line then `# RU:` line first; every `# EN:` line is followed by its `# RU:` line, one pair above `commit:`; keys `schema`, `base_branch`, `protected_branches`, `remote`, `worktree_provider`, `worktree_root: null`, `bolt_integration`, `merge_strategy`, `pr_tool`, `name_max_length`, `commit` (with the seven keys); the written values read back exactly, a multi-line `style` included.
- JSON `result`: `{ file: <absolute path>, config: <what loadGitConfig returns for the written file> }`. The file is written at the repository root whatever the working directory is; no temporary file remains.

`worktree_root` and the integrate guard
- `validateGitConfig(raw, root)` is the validation of `loadGitConfig` (same errors, same result, including `worktree_root` resolved to an absolute path) and throws `GitConfigError` (exit 7, a problem that starts with `worktree_root:`) for a root outside the parent directory of the repository after canonicalization; the parent itself and every path below it, existing or not, pass, also below a symbolic link that points inside; this holds for both providers.
- `integrate` refusal of a recorded branch: exit 3, stderr contains the recorded and the expected branch, no merge and no removal. The expected branch of a bolt is the one built from topic, bolt and intent; of a stage the one built from topic, stage and intent.

## Tests

- `integrations/specsmd/src/git/commands/config-init.test.ts` - 27 tests: `config init` (init-git-config AC-1..AC-4, EC-1..EC-3).
- `integrations/specsmd/src/git/commands/finish.test.ts` - 46 tests: `intent finish`: completeness, stages, work branches, docs mirror, patterns, repository checks, text (finish-intent-gate AC-1..AC-4, EC-1..EC-8).
- `integrations/specsmd/src/git/commands/hotfix.test.ts` - 28 tests: `hotfix start` and `hotfix finish` (release-and-hotfix-flow AC-3, AC-4, EC-1..EC-4).
- `integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts` - 13 tests: guard of `integrate` against a recorded branch that is not the work branch of the target (follow-up-integrate-guard AC-1).
- `integrations/specsmd/src/git/commands/pr.test.ts` - 15 tests: `pr prepare` (prepare-and-publish-pr AC-1, EC-1, EC-2).
- `integrations/specsmd/src/git/commands/publish.test.ts` - 31 tests: `publish` dry run and `--confirm` against a bare remote and a fake `pr_tool`, selectors and preconditions (prepare-and-publish-pr AC-2..AC-4, EC-3..EC-5; release-and-hotfix-flow EC-5).
- `integrations/specsmd/src/git/commands/release.test.ts` - 34 tests: `release start` and `release finish` (release-and-hotfix-flow AC-1, AC-2, AC-4, EC-1..EC-4).
- `integrations/specsmd/src/git/config/config.test.ts` - 30 tests: additions: `worktree_root` confinement and `validateGitConfig` (follow-up-worktree-root AC-1).
- `integrations/specsmd/src/git/finish/checks.test.ts` - 24 tests: docs mirror and scan of added lines for forbidden patterns (finish-intent-gate AC-3, AC-4, EC-1, EC-6).
- `integrations/specsmd/src/git/finish/publish-plan.test.ts` - 13 tests: ordered commands of publish, POSIX quoting checked by a real shell (prepare-and-publish-pr EC-4, AC-4).
- `integrations/specsmd/src/git/finish/pull-request-file.test.ts` - 15 tests: MR/PR file paths, title and body, file format and round trip (prepare-and-publish-pr EC-1..EC-3).
- `integrations/specsmd/src/git/finish/semver.test.ts` - 30 tests: SemVer validation, names of the branches and the tag (release-and-hotfix-flow AC-4, EC-1, EC-2).
- `integrations/specsmd/src/git/cli.test.ts` - appended 15 unplanned registration tests of the new commands (help lists the commands, subcommands, options and repeatable markers); not in the traceability.
- `integrations/specsmd/src/git/test-helpers.ts` - new fixtures and helpers: `makeDeliveryEnv`, `completeTopic`, `writeAndCommit`, `addBranchWorktree`, `deliveryBoltMd`, `unitBriefMd`, `makeFakePrTool`, `mergeRequestText`, `refsOf`, `repoShape`, `tagInfo`, `MERGE_REQUEST_PATH`, `UNIT_BRIEF_PATH`.

## Amendments of earlier tests

None. No existing assertion contradicts the integrate guard or the `worktree_root` check: the integrate tests record the built work branch names, the tests that set
`worktree_root` use a directory below the parent of the repository or build `GitConfig` objects directly. `cli.test.ts` and `config.test.ts` only gained tests.

## Stubs

Each body raises the sentinel `NotImplementedError` (a local class in every file); the types are real and `npm run typecheck` and `npm run lint` pass.

- `integrations/specsmd/src/git/finish/semver.ts` - `Semver`, `parseSemver`, `assertSemver`, `releaseBranch`, `hotfixBranch`, `versionTag`.
- `integrations/specsmd/src/git/finish/pull-request-file.ts` - `MergeRequestSelector`, `MergeRequestFile`, `ComposeInput`, `mergeRequestPath`, `composeMergeRequest`, `writeMergeRequestFile`, `readMergeRequestFile`.
- `integrations/specsmd/src/git/finish/checks.ts` - `FinishFailure`, `FinishInput`, `FinishReport`, `ALLOWED_PATHS` (empty list), `checkBolts`, `checkWorkBranches`, `checkDocsMirror`, `scanForbiddenPatterns`, `runFinishChecks`.
- `integrations/specsmd/src/git/finish/publish-plan.ts` - `PublishStep`, `PublishMergeRequest`, `PublishPlanInput`, `buildPublishPlan`, `formatCommand`.
- `integrations/specsmd/src/git/commands/finish.ts` - `createFinishCommand(deps)` (`intent finish`, options registered, `run` raises the sentinel).
- `integrations/specsmd/src/git/commands/pr.ts` - `createPrCommand(deps)` (`pr prepare`).
- `integrations/specsmd/src/git/commands/publish.ts` - `createPublishCommand(deps)`.
- `integrations/specsmd/src/git/commands/release.ts` - `createReleaseCommand(deps)` (`release start`, `release finish`).
- `integrations/specsmd/src/git/commands/hotfix.ts` - `createHotfixCommand(deps)` (`hotfix start`, `hotfix finish`).
- `integrations/specsmd/src/git/commands/config-init.ts` - `createConfigCommand()` (`config init`).
- `integrations/specsmd/src/git/config/config.ts` - new export `validateGitConfig(raw, root)`; the existing behaviour is unchanged.
- `integrations/specsmd/src/git/cli.ts` - registers the six new command factories; the registration is the only change.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "finish-intent-gate#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish of a complete intent > finish-intent-gate AC-1 exits 0, writes the MR/PR file under the intent directory and reports intent, topic, base, file, title and warnings"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish of a complete intent > finish-intent-gate AC-1 the file names source and target, carries the title and lists the changes against origin/dev"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish of a complete intent > finish-intent-gate AC-1 the text output names the file"
  "finish-intent-gate#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate AC-2 an incomplete bolt exits 3 and is listed with its id"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate AC-2 a bolt without an integrated commit exits 3 and is listed as unintegrated"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate AC-2 an unmerged local work branch of the intent exits 3 and is listed by name"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate AC-2 an incomplete unit exits 3 and is listed with its slug"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate AC-2 every failed condition is listed: two bolts, a unit and a branch give four entries"
  "finish-intent-gate#AC-3":
    tests:
      - "integrations/specsmd/src/git/finish/checks.test.ts::checkDocsMirror > finish-intent-gate AC-3 a file in docs/en without the same name in docs/ru is reported by name"
      - "integrations/specsmd/src/git/finish/checks.test.ts::checkDocsMirror > finish-intent-gate AC-3 a file in docs/ru without the same name in docs/en is reported by name"
      - "integrations/specsmd/src/git/finish/checks.test.ts::checkDocsMirror > finish-intent-gate AC-3 a pair changed in both languages is not reported"
      - "integrations/specsmd/src/git/finish/checks.test.ts::checkDocsMirror > finish-intent-gate AC-3 property: exactly the changed docs and README paths whose counterpart is not changed are reported"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish docs mirror > finish-intent-gate AC-3 a file changed in docs/en without the same name in docs/ru exits 3 naming the file"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish docs mirror > finish-intent-gate AC-3 a file changed in docs/ru without the same name in docs/en exits 3 naming the file"
  "finish-intent-gate#AC-4":
    tests:
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 a matching added line is reported with file, line and pattern"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 'a file below .claude/' is allowed and is not scanned"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 'a file below .specsmd/' is allowed and is not scanned"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 'a file below memory-bank/' is allowed and is not scanned"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 'CLAUDE.md' is allowed and is not scanned"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 'CLAUDE.local.md' is allowed and is not scanned"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 'a nested .claude directory' is not allowed and is scanned"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 'a nested memory-bank directory' is not allowed and is scanned"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 'a nested CLAUDE.md' is not allowed and is scanned"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 'a directory that only starts with .cl…' is not allowed and is scanned"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 'a file that only starts with CLAUDE.md' is not allowed and is scanned"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 every file and every pattern of the diff is reported"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 property: an added line that matches a pattern outside the allowed paths is reported with its path, line and pattern"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish forbidden patterns > finish-intent-gate AC-4 a match in the diff outside the allowed paths exits 3 with file, line and pattern"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish forbidden patterns > finish-intent-gate AC-4 the pattern list is commit.forbidden_patterns of git.yaml"
  "finish-intent-gate#EC-1":
    tests:
      - "integrations/specsmd/src/git/finish/checks.test.ts::ALLOWED_PATHS > finish-intent-gate EC-1 the fixed list is the agent directories, memory-bank and the two instruction files"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate EC-1 the reported line is the line number in the new file of a modified file"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate EC-1 removed lines and the file headers are not scanned"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate EC-1 a binary file produces no failure"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish forbidden patterns > finish-intent-gate EC-1 the reported line is the line of the new file of a modified file"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish forbidden patterns > finish-intent-gate EC-1 a match on a line that the diff does not add is not reported"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish forbidden patterns > finish-intent-gate EC-1 a match on a removed line is not reported"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish forbidden patterns > finish-intent-gate EC-1 matches in the allowed paths are not reported"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish forbidden patterns > finish-intent-gate EC-1 a binary file is skipped"
  "finish-intent-gate#EC-2":
    tests:
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate EC-2 property: every failing condition is reported, a failure never hides another and no file is written"
  "finish-intent-gate#EC-3":
    tests:
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish of a complete intent > finish-intent-gate EC-3 bolts and units of another intent are ignored"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish of a complete intent > finish-intent-gate EC-3 a legacy bolt without a git block needs only status complete and is listed in warnings"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate EC-3 a bolt whose integrated commit is not an ancestor of HEAD is listed as unintegrated"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate EC-3 an incomplete legacy bolt without a git block is listed as incomplete"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate EC-3 an intent without any bolt is refused"
  "finish-intent-gate#EC-4":
    tests:
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish of a complete intent > finish-intent-gate EC-4 a recorded stage with its integrated commit passes"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate EC-4 a recorded inception branch without an integrated commit is refused as an unintegrated stage"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate EC-4 an operations integrated commit that is not an ancestor of HEAD is refused"
  "finish-intent-gate#EC-5":
    tests:
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish of a complete intent > finish-intent-gate EC-5 a work branch of the intent that HEAD contains and branches of other intents are ignored"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate EC-5 an unmerged remote-tracking work branch of the intent is listed by name"
  "finish-intent-gate#EC-6":
    tests:
      - "integrations/specsmd/src/git/finish/checks.test.ts::checkDocsMirror > finish-intent-gate EC-6 README.md without README.ru.md and the reverse are reported like docs files"
      - "integrations/specsmd/src/git/finish/checks.test.ts::checkDocsMirror > finish-intent-gate EC-6 a docs file deleted in one language and kept in the other is reported"
      - "integrations/specsmd/src/git/finish/checks.test.ts::checkDocsMirror > finish-intent-gate EC-6 other paths are not part of the mirror"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish docs mirror > finish-intent-gate EC-6 README.md changed without README.ru.md exits 3 naming README.md"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish docs mirror > finish-intent-gate EC-6 README.md and README.ru.md changed together pass"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish docs mirror > finish-intent-gate EC-6 a docs file deleted in one language and kept in the other exits 3"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish docs mirror > finish-intent-gate EC-6 a file changed in one language in an earlier commit and in the other in a later one passes"
  "finish-intent-gate#EC-7":
    tests:
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish repository and branch checks > finish-intent-gate EC-7 an unknown intent exits 3 naming it and writes nothing"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish repository and branch checks > finish-intent-gate EC-7 a legacy intent without a git block exits 3 naming the cause"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish repository and branch checks > finish-intent-gate EC-7 a current branch other than the recorded topic exits 3 naming both"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish repository and branch checks > finish-intent-gate EC-7 a detached HEAD exits 3 naming the cause"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish repository and branch checks > finish-intent-gate EC-7 a failing git fetch exits 5 and writes nothing"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish repository and branch checks > finish-intent-gate EC-7 --no-fetch skips the fetch"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish repository and branch checks > finish-intent-gate EC-7 the fetch runs first: origin/dev is updated before the diff is taken"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish repository and branch checks > finish-intent-gate EC-7 a missing origin/dev exits 3 naming it"
  "finish-intent-gate#EC-8":
    tests:
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish repository and branch checks > finish-intent-gate EC-8 a missing intent id exits 2"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish repository and branch checks > finish-intent-gate EC-8 an invalid intent id exits 2 naming it"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish MR/PR text > finish-intent-gate EC-8 --summary, --breaking and --verification fill their sections"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish MR/PR text > finish-intent-gate EC-8 without options the breaking and verification sections state None."
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish MR/PR text > finish-intent-gate EC-8 a summary with a forbidden pattern exits 3 and leaves an existing file unchanged"
      - "integrations/specsmd/src/git/commands/finish.test.ts::intent finish MR/PR text > finish-intent-gate EC-8 a run that passes replaces an existing file"
  "prepare-and-publish-pr#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr AC-1 writes title and body to a file under the intent directory and reports them"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr AC-1 the text output names the file and the title"
  "prepare-and-publish-pr#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr AC-2 a topic dry run prints the push and the pr_tool command, one per line, and exits 0"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr AC-2 the JSON result lists the commands as argv arrays, the source and the MR/PR"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr AC-2 a dry run has no side effects and does not even fetch"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr AC-2 property: for any prepared state a dry run leaves the refs of the repository and of the remote, the tree and the files unchanged and prints the commands that --confirm runs"
  "prepare-and-publish-pr#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr AC-3 pushes the topic branch and opens the MR/PR with the prepared file in the worktree of the branch"
  "prepare-and-publish-pr#AC-4":
    tests:
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::buildPublishPlan > prepare-and-publish-pr AC-4 no step pushes to the target branch of an MR/PR"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr AC-4 a prepared file whose target is main opens an MR/PR and never pushes to main"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr AC-4 property: --confirm changes only the refs of the source branch and the tag and opens an MR/PR for every protected target"
  "prepare-and-publish-pr#EC-1":
    tests:
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::mergeRequestPath > prepare-and-publish-pr EC-1 the topic file is merge-request.md in the intent directory"
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::mergeRequestPath > prepare-and-publish-pr EC-1 a release has one file per target below memory-bank/releases/<version>"
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::mergeRequestPath > prepare-and-publish-pr EC-1 a hotfix has one file per target below memory-bank/hotfixes/<name>"
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::composeMergeRequest > prepare-and-publish-pr EC-1 the title is merge(<scope>): merge <source> into <target>"
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::composeMergeRequest > prepare-and-publish-pr EC-1 the scope of a release is release-<version> and of a hotfix hotfix-<name>"
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::composeMergeRequest > prepare-and-publish-pr EC-1 the body has the sections Summary, Changes per module, Breaking changes and Verification in this order"
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::composeMergeRequest > prepare-and-publish-pr EC-1 without a summary the Summary section states the merge and empty sections are None."
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::writeMergeRequestFile and readMergeRequestFile > prepare-and-publish-pr EC-1 the file is Markdown with the frontmatter schema, source, target and title and the body after it"
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::writeMergeRequestFile and readMergeRequestFile > prepare-and-publish-pr EC-1 the optional tag is written when it is given"
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::writeMergeRequestFile and readMergeRequestFile > prepare-and-publish-pr EC-1 a hand-written file is read into source, target, title, tag and body"
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::writeMergeRequestFile and readMergeRequestFile > prepare-and-publish-pr EC-1 a body with a line of three dashes is read back unchanged"
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::writeMergeRequestFile and readMergeRequestFile > prepare-and-publish-pr EC-1 property: reading a written file returns the same title, body, source and target"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-1 the file has the frontmatter schema, source, target and title and no tag"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-1 the body has the four sections and lists the changes of origin/dev...topic"
  "prepare-and-publish-pr#EC-2":
    tests:
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::writeMergeRequestFile and readMergeRequestFile > prepare-and-publish-pr EC-2 an existing file is replaced"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-2 the completion checks do not run: an incomplete bolt, a missing unit and a docs file in one language pass"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-2 an existing file is overwritten"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-2 --summary, --breaking and --verification fill their sections"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-2 a summary with a forbidden pattern exits 3 and leaves an existing file unchanged"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-2 an unknown intent exits 3 naming it and writes nothing"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-2 a current branch other than the recorded topic exits 3 naming both"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-2 a detached HEAD exits 3 naming the cause"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-2 a failing git fetch exits 5 and writes nothing, --no-fetch skips it"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-2 a missing origin/dev exits 3 naming it"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-2 a missing --intent exits 2 and an invalid one exits 2 naming it"
      - "integrations/specsmd/src/git/commands/pr.test.ts::pr prepare > prepare-and-publish-pr EC-2 a complete intent gives the same file as intent finish"
  "prepare-and-publish-pr#EC-3":
    tests:
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::writeMergeRequestFile and readMergeRequestFile > prepare-and-publish-pr EC-3 a missing file is refused with exit 3 naming the path"
      - "integrations/specsmd/src/git/finish/pull-request-file.test.ts::writeMergeRequestFile and readMergeRequestFile > prepare-and-publish-pr EC-3 a file with another schema is refused with exit 3"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 'no selector' exits 2 naming the selectors"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 'two selectors' exits 2 naming the selectors"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 'three selectors' exits 2 naming the selectors"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 an invalid release version exits 3 and an invalid hotfix name exits 2"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 a missing topic file exits 3 telling to run pr prepare"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 a missing release file exits 3 telling to run release finish"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 a missing hotfix file exits 3 telling to run hotfix finish"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 a release without its local tag exits 3 telling to run release finish"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 a prepared file that names another source exits 3"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 a protected source branch exits 3 and nothing is pushed or opened"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 a source that is not checked out in a registered worktree exits 3"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 an unknown intent exits 3 naming it"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 the command runs from any worktree of the repository"
  "prepare-and-publish-pr#EC-4":
    tests:
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::formatCommand > prepare-and-publish-pr EC-4 'plain words stay unquoted'"
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::formatCommand > prepare-and-publish-pr EC-4 'a space needs single quotes'"
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::formatCommand > prepare-and-publish-pr EC-4 'parentheses and a colon need single q…'"
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::formatCommand > prepare-and-publish-pr EC-4 'an empty element is two single quotes'"
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::formatCommand > prepare-and-publish-pr EC-4 'a single quote inside is closed, esca…'"
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::formatCommand > prepare-and-publish-pr EC-4 'a dollar sign and a backtick are not …'"
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::formatCommand > prepare-and-publish-pr EC-4 'a newline stays inside the quotes'"
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::formatCommand > prepare-and-publish-pr EC-4 property: a shell reads the printed line back as the same argv"
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::buildPublishPlan > prepare-and-publish-pr EC-4 a topic plan is the push of the explicit refspec and one gh call"
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::buildPublishPlan > prepare-and-publish-pr EC-4 a release plan pushes the branch, then the tag, then opens the MR/PR to main and the one to dev"
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::buildPublishPlan > prepare-and-publish-pr EC-4 the remote name of the configuration is used in the pushes"
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::buildPublishPlan > prepare-and-publish-pr EC-4 a pr_tool named glab gets the mr create shape with the body as the description"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr EC-4 every element is quoted: a title with a quote and a dollar sign is printed in single quotes"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr EC-4 a pr_tool named glab gets mr create with the body of the file as the description"
  "prepare-and-publish-pr#EC-5":
    tests:
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr EC-5 the title and the file are passed as single argv elements without a shell"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr EC-5 the glab shape passes the body of the file as one element"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr EC-5 a failing pr_tool stops the run with exit 1 naming the step and the push that was done"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr EC-5 a rejected push stops the run with exit 1 before the tag and the pr_tool"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr EC-5 a pr_tool that cannot be started exits 1 naming it"
  "release-and-hotfix-flow#AC-1":
    tests:
      - "integrations/specsmd/src/git/finish/semver.test.ts::names of the release and hotfix flows > release-and-hotfix-flow AC-1 the release branch is release/<version> and the tag is v<version>"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow AC-1 creates release/<version> from origin/dev with its worktree and prints provider, branch, worktree and base commit"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow AC-1 the text output names the provider, the branch, the worktree and the base commit"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow AC-1 with the Orca provider the worktree is created through Orca from origin/dev"
  "release-and-hotfix-flow#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow AC-2 creates the annotated local tag v<version> on the branch tip and writes the MR/PR files to main and dev"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow AC-2 each file names source, target, title and tag and lists the changes against its target"
  "release-and-hotfix-flow#AC-3":
    tests:
      - "integrations/specsmd/src/git/finish/semver.test.ts::names of the release and hotfix flows > release-and-hotfix-flow AC-3 the hotfix branch is hotfix/<name>"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow AC-3 creates hotfix/<name> from origin/main with its worktree and reports provider, branch, worktree and base commit"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow AC-3 the text output names the provider, the branch, the worktree and the base commit"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow AC-3 with the Orca provider the worktree is created through Orca from origin/main"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow AC-3 creates the annotated local tag v<version> and writes the MR/PR files to main and dev"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow AC-3 each file names source, target, title and tag"
  "release-and-hotfix-flow#AC-4":
    tests:
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow AC-4 accepts the version 0.0.0 and returns it"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow AC-4 accepts the version 1.2.0 and returns it"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow AC-4 accepts the version 10.20.30 and returns it"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow AC-4 accepts the version 0.1.0 and returns it"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow AC-4 accepts the version 1.0.100 and returns it"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow AC-4 property: a string is accepted if and only if it has the form MAJOR.MINOR.PATCH without leading zeros"
      - "integrations/specsmd/src/git/finish/semver.test.ts::names of the release and hotfix flows > release-and-hotfix-flow AC-4 a name built from an invalid version is refused with exit 3"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow AC-4 'a local branch hotfix/login-fix' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow AC-4 'a branch hotfix/login-fix on the remo…' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow AC-4 'a worktree with an untracked file' exits 3 and writes nothing"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow AC-4 'a branch that does not exist' exits 3 and writes nothing"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow AC-4 'a tag that already exists' exits 3 and writes nothing"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow AC-4 'a branch without a registered worktree' exits 3 and writes nothing"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow AC-4 'an invalid SemVer' exits 3 and writes nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow AC-4 the invalid version '1.2 without a patch' exits 3 naming the value and creates nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow AC-4 the invalid version 'v1.2.0 with a prefix' exits 3 naming the value and creates nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow AC-4 the invalid version '01.2.3 with a leading zero' exits 3 naming the value and creates nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow AC-4 the invalid version '1.2.0-rc.1 with a pre-release suffix' exits 3 naming the value and creates nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow AC-4 the invalid version 'an empty string' exits 3 naming the value and creates nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow AC-4 'a local branch release/1.2.0' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow AC-4 'a branch release/1.2.0 on the remote' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow AC-4 'a local tag v1.2.0' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow AC-4 'a directory at the worktree path' exits 3 and creates nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow AC-4 an existing tag is left as it was"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow AC-4 a second finish exits 3 because the tag exists"
  "release-and-hotfix-flow#EC-1":
    tests:
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version '1.2' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version 'v1.2.0' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version '01.2.3' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version '1.02.3' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version '1.2.03' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version '1.2.0-rc.1' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version '1.2.0+build.5' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version '1.2.3.4' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version '' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version ' 1.2.0' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version '1.2.0 ' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version '1.-2.0' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version 'a.b.c' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow EC-1 refuses the version '1..0' with exit 3 naming the value"
      - "integrations/specsmd/src/git/finish/semver.test.ts::parseSemver > release-and-hotfix-flow EC-1 returns the numeric parts of a valid version"
      - "integrations/specsmd/src/git/finish/semver.test.ts::parseSemver > release-and-hotfix-flow EC-1 returns undefined for '1.2'"
      - "integrations/specsmd/src/git/finish/semver.test.ts::parseSemver > release-and-hotfix-flow EC-1 returns undefined for '01.2.3'"
      - "integrations/specsmd/src/git/finish/semver.test.ts::parseSemver > release-and-hotfix-flow EC-1 returns undefined for '1.2.0-rc.1'"
      - "integrations/specsmd/src/git/finish/semver.test.ts::parseSemver > release-and-hotfix-flow EC-1 returns undefined for 'v1.2.0'"
      - "integrations/specsmd/src/git/finish/semver.test.ts::parseSemver > release-and-hotfix-flow EC-1 returns undefined for ''"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow EC-1 a missing --version exits 2"
  "release-and-hotfix-flow#EC-2":
    tests:
      - "integrations/specsmd/src/git/finish/semver.test.ts::names of the release and hotfix flows > release-and-hotfix-flow EC-2 a hotfix name that is not a kebab-case slug is refused with exit 2"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow EC-2 the fetch runs first: the base is the origin/main of the remote at the time of the call"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow EC-2 the name with 'uppercase letters and an underscore' exits 2 and creates nothing"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow EC-2 the name with 'a slash' exits 2 and creates nothing"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow EC-2 the name with 'an ordinal prefix' exits 2 and creates nothing"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow EC-2 the name with 'a leading dash' exits 2 and creates nothing"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow EC-2 the name with 'an empty string' exits 2 and creates nothing"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow EC-2 a missing --name exits 2"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow EC-2 a remote without main exits 3 naming origin/main"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix start > release-and-hotfix-flow EC-2 a failing git fetch exits 5 and creates nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow EC-2 the base is <remote>/<base_branch> of the configuration"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow EC-2 a base branch that does not exist on the remote exits 3 naming origin/develop"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow EC-2 a failing git fetch exits 5 and creates nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release start > release-and-hotfix-flow EC-2 the branch of a remote that was pruned is free again after the fetch"
  "release-and-hotfix-flow#EC-3":
    tests:
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow EC-3 without --name the current branch must be the hotfix branch"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow EC-3 a missing --version exits 2"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow EC-3 an invalid name exits 2"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-3 without --version the current branch must be the release branch"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-3 with --version the registered worktree of the branch is found whatever the current directory is"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-3 'a worktree with an untracked file' exits 3 and writes nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-3 'a worktree with a modified file' exits 3 and writes nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-3 'a branch that does not exist' exits 3 and writes nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-3 'a tag that already exists' exits 3 and writes nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-3 'a branch without a registered worktree' exits 3 and writes nothing"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-3 'an invalid version' exits 3 and writes nothing"
  "release-and-hotfix-flow#EC-4":
    tests:
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow EC-4 the changes of each file are taken against its own target: dev also lacks the commit that main gained"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow EC-4 --summary, --breaking and --verification fill the sections of both files"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow EC-4 a failed file write deletes the tag again"
      - "integrations/specsmd/src/git/commands/hotfix.test.ts::hotfix finish > release-and-hotfix-flow EC-4 a failing git fetch exits 5 and --no-fetch skips it"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-4 the file of main lists the changes of the branch and not those that main gained meanwhile"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-4 --summary, --breaking and --verification fill the sections of both files"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-4 a failed file write deletes the tag again"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-4 a summary with a forbidden pattern exits 3 and neither the tag nor a file is created"
      - "integrations/specsmd/src/git/commands/release.test.ts::release finish > release-and-hotfix-flow EC-4 a failing git fetch exits 5 and --no-fetch skips it"
  "release-and-hotfix-flow#EC-5":
    tests:
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > release-and-hotfix-flow EC-5 a release dry run prints the push of the branch, the push of the tag and the MR/PR to main and to dev"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > release-and-hotfix-flow EC-5 a hotfix dry run prints the same shape for hotfix/<name> and the tag"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > release-and-hotfix-flow EC-5 a release is pushed with its annotated tag and both MR/PR are opened, to main first and then to dev"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > release-and-hotfix-flow EC-5 a hotfix is pushed with its tag and both MR/PR are opened"
  "init-git-config#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init without options > init-git-config AC-1 writes memory-bank/git.yaml with every default, including the commit section"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init without options > init-git-config AC-1 the file loads through loadGitConfig to the defaults"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init without options > init-git-config AC-1 the file starts with a bilingual header comment, English line first"
  "init-git-config#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init with options > init-git-config AC-2 the written values equal the options and the file passes loadGitConfig"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init with options > init-git-config AC-2 a multi-line style with YAML special characters is written and read back unchanged"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init with options > init-git-config AC-2 property: for any valid combination of options the file loads to the values of the options"
  "init-git-config#AC-3":
    tests:
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config AC-3 'an unknown scope' exits 2 naming the option and writes nothing"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config AC-3 'an unknown language' exits 2 naming the option and writes nothing"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config AC-3 'a regular expression that does not co…' exits 2 naming the option and writes nothing"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config AC-3 'a second regular expression that does…' exits 2 naming the option and writes nothing"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config AC-3 'a commit type with a digit first' exits 2 naming the option and writes nothing"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config AC-3 'a commit type with a space' exits 2 naming the option and writes nothing"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config AC-3 'an empty commit type' exits 2 naming the option and writes nothing"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config AC-3 'an empty forbidden pattern' exits 2 naming the option and writes nothing"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config AC-3 'an empty style' exits 2 naming the option and writes nothing"
  "init-git-config#AC-4":
    tests:
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config AC-4 an existing memory-bank/git.yaml exits 3 and stays unchanged"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config AC-4 a file that loadGitConfig would refuse is not replaced either"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config AC-4 the refusal is reported under problems with --json"
  "init-git-config#EC-1":
    tests:
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init without options > init-git-config EC-1 every EN comment line is followed by its RU line and the commit section has its own pair"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init with options > init-git-config EC-1 an option replaces the whole default of its key: the lists are not merged with the defaults"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init with options > init-git-config EC-1 keys that are not given keep their defaults, and the keys outside commit are the defaults with worktree_root null"
  "init-git-config#EC-2":
    tests:
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init without options > init-git-config EC-2 the missing memory-bank directory is created and no temporary file is left"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init without options > init-git-config EC-2 an existing memory-bank directory with other files is kept"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init refusals > init-git-config EC-2 a dangling symbolic link at the path is never replaced: exit 3 and the link stays"
  "init-git-config#EC-3":
    tests:
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init without options > init-git-config EC-3 --json reports the file and the effective configuration"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init without options > init-git-config EC-3 run from a subdirectory the file is written at the root of the repository"
      - "integrations/specsmd/src/git/commands/config-init.test.ts::config init without options > init-git-config EC-3 outside a git repository the command exits 3 and writes nothing"
  "follow-up-integrate-guard#AC-1":
    tests:
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a bolt refuses a recorded branch that is not the work branch of the bolt > follow-up-integrate-guard AC-1 a bolt.md git.branch that is 'the work branch of another topic' exits 3 naming both branches and nothing is merged or removed"
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a bolt refuses a recorded branch that is not the work branch of the bolt > follow-up-integrate-guard AC-1 a bolt.md git.branch that is 'a release branch' exits 3 naming both branches and nothing is merged or removed"
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a bolt refuses a recorded branch that is not the work branch of the bolt > follow-up-integrate-guard AC-1 a bolt.md git.branch that is 'a hotfix branch' exits 3 naming both branches and nothing is merged or removed"
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a bolt refuses a recorded branch that is not the work branch of the bolt > follow-up-integrate-guard AC-1 a bolt.md git.branch that is 'a work branch of another stage' exits 3 naming both branches and nothing is merged or removed"
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a bolt refuses a recorded branch that is not the work branch of the bolt > follow-up-integrate-guard AC-1 a bolt.md git.branch that is 'a work branch of another bolt' exits 3 naming both branches and nothing is merged or removed"
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a bolt refuses a recorded branch that is not the work branch of the bolt > follow-up-integrate-guard AC-1 a bolt.md git.branch that is 'a work branch of another intent' exits 3 naming both branches and nothing is merged or removed"
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a bolt refuses a recorded branch that is not the work branch of the bolt > follow-up-integrate-guard AC-1 a bolt.md git.branch that is 'a branch with an invalid name' exits 3 naming both branches and nothing is merged or removed"
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a stage refuses a recorded branch that is not the work branch of the stage > follow-up-integrate-guard AC-1 a requirements.md inception_branch that is 'the work branch of another topic' exits 3 naming both branches and nothing is merged or removed"
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a stage refuses a recorded branch that is not the work branch of the stage > follow-up-integrate-guard AC-1 a requirements.md inception_branch that is 'a release branch' exits 3 naming both branches and nothing is merged or removed"
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a stage refuses a recorded branch that is not the work branch of the stage > follow-up-integrate-guard AC-1 a requirements.md inception_branch that is 'a work branch of another stage' exits 3 naming both branches and nothing is merged or removed"
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a stage refuses a recorded branch that is not the work branch of the stage > follow-up-integrate-guard AC-1 a requirements.md inception_branch that is 'a work branch of another intent' exits 3 naming both branches and nothing is merged or removed"
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a stage refuses a recorded branch that is not the work branch of the stage > follow-up-integrate-guard AC-1 a requirements.md inception_branch that is 'a construction branch of a bolt' exits 3 naming both branches and nothing is merged or removed"
      - "integrations/specsmd/src/git/commands/integrate-delivery-findings.test.ts::integrate of a stage refuses a recorded branch that is not the work branch of the stage > follow-up-integrate-guard AC-1 a requirements.md inception_branch that is 'a branch with an invalid name' exits 3 naming both branches and nothing is merged or removed"
  "follow-up-worktree-root#AC-1":
    tests:
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 loadGitConfig refuses 'an absolute path beside the parent di…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 loadGitConfig refuses 'the directory above the parent direct…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 loadGitConfig refuses 'the file system root' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 loadGitConfig refuses 'a relative path that leaves the paren…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 loadGitConfig refuses 'a relative path to the directory abov…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 loadGitConfig refuses 'a path that climbs out with a dot-dot…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 loadGitConfig refuses 'a symbolic link below the parent that…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 loadGitConfig refuses 'a new directory below a symbolic link…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 loadGitConfig refuses 'a deeper new directory below a symbol…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig refuses 'an absolute path beside the parent di…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig refuses 'the directory above the parent direct…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig refuses 'the file system root' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig refuses 'a relative path that leaves the paren…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig refuses 'a relative path to the directory abov…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig refuses 'a path that climbs out with a dot-dot…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig refuses 'a symbolic link below the parent that…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig refuses 'a new directory below a symbolic link…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig refuses 'a deeper new directory below a symbol…' with exit 7 naming worktree_root"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 a root outside the parent directory is refused for the provider git"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 a root outside the parent directory is refused for the provider orca"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig accepts 'the parent directory itself' and returns the absolute path"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig accepts 'a directory below the parent that doe…' and returns the absolute path"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig accepts 'a relative path below the parent' and returns the absolute path"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig accepts 'the parent directory as a relative pa…' and returns the absolute path"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig accepts 'an existing directory below the parent' and returns the absolute path"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig accepts 'a symbolic link below the parent that…' and returns the absolute path"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig accepts 'a new directory below a symbolic link…' and returns the absolute path"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig accepts null and a missing key and uses the parent directory of the repository"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 validateGitConfig reports a schema error with its path, like loadGitConfig"
      - "integrations/specsmd/src/git/config/config.test.ts::worktree_root > follow-up-worktree-root AC-1 a command run with a root outside the parent directory exits 7 naming worktree_root"
properties:
  - { ref: "finish-intent-gate#AC-3", test: "integrations/specsmd/src/git/finish/checks.test.ts::checkDocsMirror > finish-intent-gate AC-3 property: exactly the changed docs and README paths whose counterpart is not changed are reported" }
  - { ref: "finish-intent-gate#AC-4", test: "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns > finish-intent-gate AC-4 property: an added line that matches a pattern outside the allowed paths is reported with its path, line and pattern" }
  - { ref: "prepare-and-publish-pr#EC-4", test: "integrations/specsmd/src/git/finish/publish-plan.test.ts::formatCommand > prepare-and-publish-pr EC-4 property: a shell reads the printed line back as the same argv" }
  - { ref: "prepare-and-publish-pr#EC-1", test: "integrations/specsmd/src/git/finish/pull-request-file.test.ts::writeMergeRequestFile and readMergeRequestFile > prepare-and-publish-pr EC-1 property: reading a written file returns the same title, body, source and target" }
  - { ref: "release-and-hotfix-flow#AC-4", test: "integrations/specsmd/src/git/finish/semver.test.ts::assertSemver > release-and-hotfix-flow AC-4 property: a string is accepted if and only if it has the form MAJOR.MINOR.PATCH without leading zeros" }
  - { ref: "init-git-config#AC-2", test: "integrations/specsmd/src/git/commands/config-init.test.ts::config init with options > init-git-config AC-2 property: for any valid combination of options the file loads to the values of the options" }
  - { ref: "finish-intent-gate#EC-2", test: "integrations/specsmd/src/git/commands/finish.test.ts::intent finish completeness > finish-intent-gate EC-2 property: every failing condition is reported, a failure never hides another and no file is written" }
  - { ref: "prepare-and-publish-pr#AC-2", test: "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr AC-2 property: for any prepared state a dry run leaves the refs of the repository and of the remote, the tree and the files unchanged and prints the commands that --confirm runs" }
  - { ref: "prepare-and-publish-pr#AC-4", test: "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr AC-4 property: --confirm changes only the refs of the source branch and the tag and opens an MR/PR for every protected target" }
extensions:
  "f-f66088d62c97": { tests: ["integrations/specsmd/src/git/commands/delivery-findings.test.ts::tool-generated MR/PR titles under a commit.types list without merge > prepare-and-publish-pr EC-1 f-f66088d62c97 intent finish of a complete intent exits 0 and writes the file", "integrations/specsmd/src/git/commands/delivery-findings.test.ts::tool-generated MR/PR titles under a commit.types list without merge > prepare-and-publish-pr EC-1 f-f66088d62c97 pr prepare exits 0 and writes the file", "integrations/specsmd/src/git/commands/delivery-findings.test.ts::tool-generated MR/PR titles under a commit.types list without merge > release-and-hotfix-flow EC-4 f-f66088d62c97 release finish exits 0 and writes both files", "integrations/specsmd/src/git/commands/delivery-findings.test.ts::tool-generated MR/PR titles under a commit.types list without merge > release-and-hotfix-flow EC-4 f-f66088d62c97 hotfix finish exits 0 and writes both files"], epoch: 3 }
  "f-414842fc2ef0": { tests: ["integrations/specsmd/src/git/commands/delivery-findings.test.ts::publish refuses a pr_tool path that is relative > prepare-and-publish-pr EC-5 f-414842fc2ef0 'a path with a directory' exits 3 naming pr_tool in the dry run", "integrations/specsmd/src/git/commands/delivery-findings.test.ts::publish refuses a pr_tool path that is relative > prepare-and-publish-pr EC-5 f-414842fc2ef0 'a dot-slash path' exits 3 naming pr_tool in the dry run", "integrations/specsmd/src/git/commands/delivery-findings.test.ts::publish refuses a pr_tool path that is relative > prepare-and-publish-pr EC-5 f-414842fc2ef0 'a path with a directory' exits 3 naming pr_tool with --confirm and nothing is pushed or run", "integrations/specsmd/src/git/commands/delivery-findings.test.ts::publish refuses a pr_tool path that is relative > prepare-and-publish-pr EC-5 f-414842fc2ef0 'a dot-slash path' exits 3 naming pr_tool with --confirm and nothing is pushed or run"], epoch: 3 }
```

## Properties

- `finish-intent-gate#AC-3`: the docs mirror check reports exactly the changed `docs/en/<p>`, `docs/ru/<p>`, `README.md`, `README.ru.md` whose counterpart is not changed - generator: subsets of a pool of docs, README and other paths with random kinds A, M, D.
- `finish-intent-gate#AC-4`: an added matching line outside the allowed paths is reported with its path, line number and pattern, inside the allowed paths nothing - generator: `git diff -U0` text of new files with 1..8 lines drawn from matching and plain lines, paths drawn from allowed and open paths.
- `finish-intent-gate#EC-2`: for any combination of failing conditions every one is reported and no file is written - generator: records of six booleans (incomplete bolt, unintegrated bolt, unmerged branch, incomplete unit, docs, pattern), at least one true (8 runs on real repositories).
- `prepare-and-publish-pr#AC-2`: a dry run leaves the refs of the repository and of the remote, the tree and the files unchanged and prints the commands of `--confirm` - generator: the selector (topic, release, hotfix), 5 runs on real repositories.
- `prepare-and-publish-pr#AC-4`: `--confirm` changes only the refs of the source branch and the tag and opens an MR/PR per target - generator: the selector (topic, release, hotfix), 5 runs.
- `prepare-and-publish-pr#EC-1`: reading a written MR/PR file returns the same title, body, source, target and tag - generator: printable titles of 1..60 characters (spaces and YAML specials included), bodies of 0..6 printable lines, two sources, two targets, optional tag.
- `prepare-and-publish-pr#EC-4`: a POSIX shell reads the line printed by `formatCommand` back as the same argv - generator: 1..5 elements, arbitrary strings and quote, dollar, backtick, backslash, newline and glob samples; the line is run through `sh -c "printf '%s\0' ..."`.
- `release-and-hotfix-flow#AC-4`: `assertSemver` accepts a string if and only if it is `MAJOR.MINOR.PATCH` of integers without leading zeros - generator: arbitrary strings, valid triples, digit triples with leading zeros, triples with a prefix or suffix mark.
- `init-git-config#AC-2`: the file written for any valid combination of options loads to the values of the options - generator: 1..4 unique commit types, scope, flag, 1..3 unique valid patterns, language, 1..3 line styles with YAML specials (15 runs on real repositories).

## Manual Criteria

None. Orca is covered by `FakeOrca`, the remote by a bare local repository and `pr_tool` by an executable that logs its argv; the real `gh`, `glab` and `orca` are never started.
A smoke run of `publish --confirm` against a real forge stays with the human at CP-C, as the plan states. Two clauses are covered by a proxy:
the exclusive create of `config init` against a file that appears concurrently (`init-git-config#EC-2`) by a dangling symbolic link at the path, which an existence check does
not see but an exclusive create refuses; the fallback of the provider session on a failing Orca `create` is covered by the earlier start tests and not repeated.

## Extensions

- `f-f66088d62c97` (epoch 3): tool-generated `merge(<scope>)` MR/PR titles are refused when `commit.types` lacks `merge` - `integrations/specsmd/src/git/commands/delivery-findings.test.ts::tool-generated MR/PR titles under a commit.types list without merge > prepare-and-publish-pr EC-1 f-f66088d62c97 intent finish of a complete intent exits 0 and writes the file` ; `integrations/specsmd/src/git/commands/delivery-findings.test.ts::tool-generated MR/PR titles under a commit.types list without merge > prepare-and-publish-pr EC-1 f-f66088d62c97 pr prepare exits 0 and writes the file` ; `integrations/specsmd/src/git/commands/delivery-findings.test.ts::tool-generated MR/PR titles under a commit.types list without merge > release-and-hotfix-flow EC-4 f-f66088d62c97 release finish exits 0 and writes both files` ; `integrations/specsmd/src/git/commands/delivery-findings.test.ts::tool-generated MR/PR titles under a commit.types list without merge > release-and-hotfix-flow EC-4 f-f66088d62c97 hotfix finish exits 0 and writes both files`
- `f-414842fc2ef0` (epoch 3): `publish` runs a relative `pr_tool` path; a path with a separator must be refused with exit 3 in the dry run and with `--confirm` - `integrations/specsmd/src/git/commands/delivery-findings.test.ts::publish refuses a pr_tool path that is relative > prepare-and-publish-pr EC-5 f-414842fc2ef0 'a path with a directory' exits 3 naming pr_tool in the dry run` ; `integrations/specsmd/src/git/commands/delivery-findings.test.ts::publish refuses a pr_tool path that is relative > prepare-and-publish-pr EC-5 f-414842fc2ef0 'a dot-slash path' exits 3 naming pr_tool in the dry run` ; `integrations/specsmd/src/git/commands/delivery-findings.test.ts::publish refuses a pr_tool path that is relative > prepare-and-publish-pr EC-5 f-414842fc2ef0 'a path with a directory' exits 3 naming pr_tool with --confirm and nothing is pushed or run` ; `integrations/specsmd/src/git/commands/delivery-findings.test.ts::publish refuses a pr_tool path that is relative > prepare-and-publish-pr EC-5 f-414842fc2ef0 'a dot-slash path' exits 3 naming pr_tool with --confirm and nothing is pushed or run`

An unlinked guard test in the same file (`finish-intent-gate EC-8 f-f66088d62c97 a forbidden pattern in the summary is still refused ...`) passes against the current code.
