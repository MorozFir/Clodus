---
stage: plan
bolt: git-cli-delivery-87d7fac1
created: 2026-10-10T23:45:00Z
---

# Plan - git-cli

## Objective

Deliver the completion gate of an intent (`aidlc-git intent finish`), the preparation and confirmed publication of
MR/PR (`aidlc-git pr prepare`, `aidlc-git publish --confirm`), the Gitflow release and hotfix flows
(`release start|finish`, `hotfix start|finish`) and the project configuration writer (`aidlc-git config init`).
The plan also contains three deferred findings of earlier bolts: f-47e8296872f5 and f-dd1e650bf393 of
git-cli-commits-87d7fac1 (`integrate` refuses any recorded branch that is not a work branch of the target) and
f-d17382744bf2 of git-cli-worktrees-87d7fac1 (validation of `worktree_root`).
Stories: finish-intent-gate, prepare-and-publish-pr, release-and-hotfix-flow, init-git-config.

## Criteria

Copied verbatim from the story files. The stories have no edge cases; `#EC-n` are added by this plan (not verbatim) and
are marked as such. The three findings are criteria `follow-up-*` (not stories; marked plan).

### finish-intent-gate

- `finish-intent-gate#AC-1`: **Given** all units and bolts complete and integrated, no unmerged work branch, mirrored docs, clean diff, **When** it runs, **Then** exit 0 and the MR/PR title and body file is written
- `finish-intent-gate#AC-2`: **Given** an incomplete bolt, an unintegrated bolt or an unmerged work branch, **When** it runs, **Then** exit 3 listing each
- `finish-intent-gate#AC-3`: **Given** a file changed in `docs/en/` without the same name in `docs/ru/` (or the reverse), **When** it runs, **Then** exit 3 naming the file
- `finish-intent-gate#AC-4`: **Given** an `agent_mention_patterns` match in the diff to `<remote>/<base>` outside the allowed paths, **When** it runs, **Then** exit 3 with file, line and pattern
- `finish-intent-gate#EC-1` (plan): the pattern list of AC-4 is `commit.forbidden_patterns` of `git.yaml` (the story name `agent_mention_patterns` is the A8 list); only lines added by the diff are scanned (`git diff -U0 <remote>/<base>...HEAD`), the reported line is the line number in the new file; paths below `.claude/`, `.specsmd/`, `memory-bank/` and the files `CLAUDE.md`, `CLAUDE.local.md` are never scanned (fixed list); binary files are skipped
- `finish-intent-gate#EC-2` (plan): the evidence list: every failed condition is reported in `problems` (one line each) and in `failures` (`{ check, message, path?, line?, pattern?, branch?, bolt?, unit? }`), all checks run even after the first failure; a bolt, unit, integration, branch, docs or pattern failure never hides another
- `finish-intent-gate#EC-3` (plan): a bolt of the intent (`memory-bank/bolts/*/bolt.md` with `intent: <id>`) is complete when `status: complete`; integrated when `git.integrated_commit` is set and is an ancestor of `HEAD`; a bolt without a `git:` block (legacy) needs only `status: complete` and is listed in `warnings`; an intent without any bolt is refused; a unit directory of the intent is complete when `unit-brief.md` has `status: complete`
- `finish-intent-gate#EC-4` (plan): a recorded `inception_branch` / `operations_branch` without `<stage>_integrated_commit` (an ancestor of `HEAD`) is refused as an unintegrated stage; a stage without a recorded branch is ignored
- `finish-intent-gate#EC-5` (plan): an unmerged work branch is any local branch or remote-tracking branch of `<remote>` that `classifyBranchName` classes as `work` with `intent` equal to the intent and that is not an ancestor of `HEAD`; branches of other intents are ignored
- `finish-intent-gate#EC-6` (plan): `README.md` changed without `README.ru.md` (or the reverse) is refused like a docs file; a docs file deleted in one language and kept in the other is refused; the mirror check compares the sets of paths changed by `<remote>/<base>...HEAD`
- `finish-intent-gate#EC-7` (plan): the command runs in the topic worktree: unknown or legacy intent, a current branch other than the recorded `topic_branch`, detached `HEAD` -> exit 3 naming the cause, nothing written; `git fetch --prune <remote>` runs first (failure -> exit 5, nothing written; `--no-fetch` skips it); a missing `<remote>/<base>` -> exit 3
- `finish-intent-gate#EC-8` (plan): the file is `memory-bank/intents/<intent>/merge-request.md` (format of `prepare-and-publish-pr#EC-1`); `--summary`, `--breaking` (repeatable), `--verification` (repeatable) fill the sections; the text is validated with `assertValidMessage`; a refused run writes nothing and leaves an existing file unchanged; a missing intent id or an invalid id -> exit 2
- Properties: see "Properties"

### prepare-and-publish-pr

- `prepare-and-publish-pr#AC-1`: **Given** `pr prepare` for the topic, **When** it runs, **Then** title and body are written to a file under the intent directory
- `prepare-and-publish-pr#AC-2`: **Given** `publish` without `--confirm`, **When** it runs, **Then** exact push and `pr_tool` commands are printed, no side effects, exit 0
- `prepare-and-publish-pr#AC-3`: **Given** `publish --confirm`, **When** it runs, **Then** the branch is pushed and the MR/PR is opened with the prepared file (tests use a bare local remote and a fake `pr_tool`)
- `prepare-and-publish-pr#AC-4`: **Given** a target of `main` or `dev`, **When** publish runs, **Then** it always opens an MR/PR, never pushes to the protected branch
- `prepare-and-publish-pr#EC-1` (plan): the MR/PR file is Markdown with frontmatter `schema: aidlc-merge-request/v1`, `source`, `target`, `title` and optional `tag`; the body is the text after the frontmatter; paths: topic `memory-bank/intents/<intent>/merge-request.md`, release `memory-bank/releases/<version>/to-main.md` and `to-dev.md`, hotfix `memory-bank/hotfixes/<name>/to-main.md` and `to-dev.md`; the title is `merge(<scope>): merge <source> into <target>` with scope = intent id (topic), `release-<version>` or `hotfix-<name>`; the body has the sections Summary, Changes per module, Breaking changes, Verification (the sections of `renderPullRequest`) built from `git diff --name-status <remote>/<target>...<source>`
- `prepare-and-publish-pr#EC-2` (plan): `pr prepare --intent <id>` (options of `finish-intent-gate#EC-8`, `--no-fetch`) runs the same checks of repository and branch as `finish-intent-gate#EC-7` but not the completion checks, and overwrites an existing file
- `prepare-and-publish-pr#EC-3` (plan): `publish` takes one selector, `--intent <id>`, `--release <version>` or `--hotfix <name>` (none or several -> exit 2); the source is the branch of the selector (recorded topic, `release/<version>`, `hotfix/<name>`); the prepared file(s) must exist and name that source, otherwise exit 3 `run pr prepare` / `release finish` / `hotfix finish`; a source that is protected (`protected_branches`) or not checked out in a registered worktree -> exit 3
- `prepare-and-publish-pr#EC-4` (plan): the printed commands are argv arrays rendered with POSIX quoting, one per line, in execution order: `git push <remote> refs/heads/<source>:refs/heads/<source>`, for a release/hotfix `git push <remote> refs/tags/v<version>`, then per MR/PR the `pr_tool` call; the call shape is `<pr_tool> pr create --base <target> --head <source> --title <title> --body-file <file>` and for a `pr_tool` whose basename is `glab` `<pr_tool> mr create --target-branch <target> --source-branch <source> --title <title> --description <body>`; without `--confirm` nothing runs, not even `git fetch`
- `prepare-and-publish-pr#EC-5` (plan): `publish --confirm` pushes with the explicit refspec above (never to a protected branch), then the tag(s), then runs the `pr_tool` for each file; a failing step stops the run with exit 1 naming the step and the steps already done; the JSON result lists `{ source, pushed, tag, merge_requests: [{ target, title, file }] }`; the `pr_tool` runs in the worktree of the source with an argv array (no shell); a `pr_tool` that cannot be started -> exit 1
- Properties: see "Properties"

### release-and-hotfix-flow

- `release-and-hotfix-flow#AC-1`: **Given** `release start --version 1.2.0`, **When** it runs, **Then** `release/1.2.0` from `<remote>/dev` with its worktree
- `release-and-hotfix-flow#AC-2`: **Given** `release finish`, **When** it runs, **Then** local tag `v1.2.0` and MR/PR files to `main` and `dev`
- `release-and-hotfix-flow#AC-3`: **Given** `hotfix start --name x` and `hotfix finish --version 1.2.1`, **When** they run, **Then** `hotfix/x` from `<remote>/main`, tag `v1.2.1`, MR/PR files to `main` and `dev`
- `release-and-hotfix-flow#AC-4`: **Given** an invalid SemVer, an existing tag or branch, **When** it runs, **Then** exit 3
- `release-and-hotfix-flow#EC-1` (plan): SemVer is `MAJOR.MINOR.PATCH` of non-negative integers without leading zeros (pre-release and build suffixes are refused: `classifyBranchName` knows only `release/<major>.<minor>.<patch>`); `1.2`, `v1.2.0`, `01.2.3`, `1.2.0-rc.1`, an empty string -> exit 3 naming the value; a missing `--version` of `release start` -> exit 2
- `release-and-hotfix-flow#EC-2` (plan): `start` runs `git fetch --prune <remote>` (failure -> exit 5, nothing created), uses the base `<remote>/<base_branch>` for a release and `<remote>/main` for a hotfix, refuses when the branch exists locally or on the remote, when the tag `v<version>` exists (release start) or when the base ref is missing, creates the branch and its worktree through the configured provider (`ProviderSession`) and prints provider, branch, worktree and base commit; a hotfix name is a kebab-case slug (invalid -> exit 2)
- `release-and-hotfix-flow#EC-3` (plan): `release finish [--version <v>]` and `hotfix finish --version <v> [--name <n>]` work on the registered worktree of `release/<v>` / `hotfix/<n>` (found in `git worktree list`, whatever the current directory is); without `--version` (release) or `--name` (hotfix) the current branch must be that branch; the worktree must be clean, the branch must exist, the tag `v<version>` must not exist (local) -> otherwise exit 3, nothing written
- `release-and-hotfix-flow#EC-4` (plan): `finish` creates the annotated local tag `v<version>` (message `release <version>` / `hotfix <version>`) on the tip of the branch, then writes the two MR/PR files into the worktree of the branch (format `prepare-and-publish-pr#EC-1`, `tag: v<version>`, `--summary`/`--breaking`/`--verification` as for `pr prepare`); no push, no remote call besides the initial `git fetch --prune` (`--no-fetch` skips it); on a failed file write the tag is deleted again
- `release-and-hotfix-flow#EC-5` (plan): `publish --release <v>` / `--hotfix <n>` pushes the branch, then the tag, then opens the MR/PR to `main` and the one to `dev` (`prepare-and-publish-pr#EC-4`); the tag is pushed by no other command
- Properties: see "Properties"

### init-git-config

- `init-git-config#AC-1`: **Given** no `memory-bank/git.yaml` and no options, **When** `config init` runs, **Then** the file is written with every default, including `commit:` (convention, types, scope, body_required, forbidden_patterns, language, style) and a bilingual header comment
- `init-git-config#AC-2`: **Given** options `--commit-type` (repeatable), `--scope required|optional`, `--body-required`, `--forbidden-pattern` (repeatable), `--language en|ru|any`, `--style <text>`, **When** it runs, **Then** the written values equal the options and the file passes `loadGitConfig`
- `init-git-config#AC-3`: **Given** an invalid option value (unknown scope, invalid regular expression), **When** it runs, **Then** exit 2 or 7 naming the option; nothing written
- `init-git-config#AC-4`: **Given** an existing `memory-bank/git.yaml`, **When** it runs, **Then** exit 3, the file is unchanged
- `init-git-config#EC-1` (plan): an option given replaces the whole default of its key (`--commit-type` and `--forbidden-pattern` replace the lists); the keys outside `commit:` are written with the defaults of `DEFAULT_GIT_CONFIG` (`worktree_root: null`); the generated text is parsed and validated (`validateGitConfig`) before it is written, so a file that `loadGitConfig` would refuse is never written; the written file keeps one `# EN:` / `# RU:` comment pair per section, as the project file does
- `init-git-config#EC-2` (plan): an invalid `--commit-type` (empty, not matching the validator of `commit.types`), an empty `--forbidden-pattern`, an empty `--style` -> exit 2 naming the option; a regular expression that does not compile -> exit 2 naming `--forbidden-pattern` and the value; the missing `memory-bank/` directory is created; the write is atomic (`writeAtomic`) and never replaces a file that appeared concurrently (exit 3)
- `init-git-config#EC-3` (plan): `--json` result `{ file, config }` with the effective values; outside a repository -> exit 3
- Properties: see "Properties"

### follow-up findings (plan)

- `follow-up-integrate-guard#AC-1` (f-47e8296872f5, f-dd1e650bf393): `integrate` refuses (exit 3, naming the recorded and the expected branch, nothing merged or removed) a recorded work branch (`bolt.md` `git.branch`, `requirements.md` `<stage>_branch`) that is not a work branch of this target: `classifyBranchName` must give kind `work` with `topic` equal to the topic branch of the intent, `intent` equal to `--intent`, stage `construction` and `segment` equal to `boltSegment(<bolt>, <intent>)` for `--bolt`, stage equal to `--stage` (and no segment) otherwise; another intent's topic, a `release/*` or `hotfix/*` branch, a work branch of another stage, bolt or intent and an invalid name are refused; the branch built from the ids (no record) passes by construction; the existing refusal of the topic and protected branches stays
- `follow-up-worktree-root#AC-1` (f-d17382744bf2): `loadGitConfig` / `validateGitConfig` refuse (exit 7, path `worktree_root`) a `worktree_root` whose resolved path (absolute or relative to the repository root, canonicalized through the nearest existing ancestor so that a symlink cannot leave the area) is not the parent directory of the repository or a path below it; `null` and values below the parent are accepted; the check applies to both providers

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`. `src/bin/aidlc-git.ts` and `package.json` are
  not changed (the entry point reads `gitCliSpec`).
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `**/test-helpers.*`, `test/**`,
  `vitest.config.*`). Test data of this bolt: `integrations/specsmd/testdata/git-cli-delivery-87d7fac1/**` if needed.
- `owned_paths` extension requested at CP-A (set in `bolt.md`): `src/git/commands/integrate*.ts` (guard of
  `follow-up-integrate-guard`), `src/git/config/config.ts`, `src/git/config/config.test.ts` (`validateGitConfig`,
  `worktree_root`), `src/git/cli.ts`, `src/git/cli.test.ts`, `src/git/test-helpers.ts` (registration, shared fixtures).
  Existing tests whose assertions the guard or the config check change (`integrate*.test.ts`, `config.test.ts`,
  `cli.test.ts`) are updated in place by the test author before the lock (procedural, reported at CP-B). Read-only
  reuse, no edit: `commands/common.ts`, `commands/start-context.ts` (`openEnvironment`, `ProviderSession`,
  `eventTimestamp`, `GitCliDeps`), `commands/commit-files.ts`, `messages/**` (`branchChanges`, `renderChangeList`,
  `assertValidMessage`, `renderPullRequest`), `rules/**`, `state/**`, `worktree/**`, `fetch.ts`.
- `stub_files` (declared in `bolt.md` `verification.stub_files`; each stub throws `NotImplementedError` and exports the
  names the tests import):
  - `integrations/specsmd/src/git/finish/checks.ts`
  - `integrations/specsmd/src/git/finish/pull-request-file.ts`
  - `integrations/specsmd/src/git/finish/semver.ts`
  - `integrations/specsmd/src/git/finish/publish-plan.ts`
  - `integrations/specsmd/src/git/commands/finish.ts`
  - `integrations/specsmd/src/git/commands/pr.ts`
  - `integrations/specsmd/src/git/commands/publish.ts`
  - `integrations/specsmd/src/git/commands/release.ts`
  - `integrations/specsmd/src/git/commands/hotfix.ts`
  - `integrations/specsmd/src/git/commands/config-init.ts`
  - `integrations/specsmd/src/git/config/config.ts` (stub of the new export `validateGitConfig` only)
  - `integrations/specsmd/src/git/cli.ts` (registers `intent finish`, `pr prepare`, `publish`, `release`, `hotfix`, `config init`; the registration is the only change)
- Public interfaces touched:
  - `aidlc-git intent finish <intent-id> [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]`;
    JSON `result`: `{ intent, topic, base, file, title, warnings: string[] }`; refusal: exit 3, `problems: string[]`,
    `failures: [{ check, message, ... }]`
  - `aidlc-git pr prepare --intent <id>` with the same options; JSON `result`: `{ intent, topic, base, file, title, body, warnings }`
  - `aidlc-git publish (--intent <id> | --release <version> | --hotfix <name>) [--confirm]`; JSON `result`:
    `{ confirmed: boolean, commands: string[][], source, tag?, merge_requests: [{ target, title, file }] }`
  - `aidlc-git release start --version <semver>`, `release finish [--version <semver>] [--summary ...]...`,
    `hotfix start --name <slug>`, `hotfix finish --version <semver> [--name <slug>] [...]`; JSON `result`:
    start `{ kind, branch, worktree, provider, base_commit }`, finish `{ kind, branch, tag, files: string[], merge_requests }`
  - `aidlc-git config init [--commit-type <t>]... [--scope required|optional] [--body-required] [--forbidden-pattern <re>]... [--language en|ru|any] [--style <text>]`; JSON `result`: `{ file, config }`
  - `finish/semver.ts`: `parseSemver`, `assertSemver(version): string` (refusal, exit 3), `releaseBranch`, `hotfixBranch`, `versionTag`
  - `finish/pull-request-file.ts`: `mergeRequestPath(selector)`, `composeMergeRequest(input): { title, body }`, `writeMergeRequestFile`, `readMergeRequestFile`
  - `finish/checks.ts`: `checkBolts`, `checkWorkBranches`, `checkDocsMirror(changes): FinishFailure[]`, `scanForbiddenPatterns`, `ALLOWED_PATHS`, `runFinishChecks`
  - `finish/publish-plan.ts`: `buildPublishPlan(input): PublishStep[]`, `formatCommand(argv): string`
  - `config/config.ts`: `validateGitConfig(raw: unknown, root: string): GitConfig` (the validation `loadGitConfig` already runs, exported)
  - File formats: MR/PR files of `prepare-and-publish-pr#EC-1`; tags `v<version>`; no change to `bolt.md` / `requirements.md` `git:` blocks

## Planned Traceability

Test names are fixed by the test author in `vc-02-test-plan.md`; files are planned.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `finish-intent-gate#AC-1`, `#EC-7`, `#EC-8` | `src/git/commands/finish.test.ts` :: intent finish | temporary repository with bare local remote, real git, intent fixture |
| `finish-intent-gate#AC-2`, `#EC-2..5` | `src/git/finish/checks.test.ts`, `finish.test.ts` :: completeness | incomplete bolt, unintegrated bolt, unmerged work branch, legacy bolt, stage record |
| `finish-intent-gate#AC-3`, `#EC-6` | `src/git/finish/checks.test.ts` :: docs mirror | property test over path sets |
| `finish-intent-gate#AC-4`, `#EC-1` | `src/git/finish/checks.test.ts`, `finish.test.ts` :: forbidden patterns | added lines only, allowed paths, line numbers |
| `prepare-and-publish-pr#AC-1`, `#EC-1`, `#EC-2` | `src/git/commands/pr.test.ts`, `src/git/finish/pull-request-file.test.ts` :: pr prepare | file format round trip |
| `prepare-and-publish-pr#AC-2`, `#EC-3`, `#EC-4` | `src/git/commands/publish.test.ts`, `src/git/finish/publish-plan.test.ts` :: publish dry run | refs of the remote and the tree unchanged |
| `prepare-and-publish-pr#AC-3`, `#AC-4`, `#EC-5` | `src/git/commands/publish.test.ts` :: publish --confirm | bare local remote, fake `pr_tool` script that logs its argv |
| `release-and-hotfix-flow#AC-1`, `#EC-1`, `#EC-2` | `src/git/commands/release.test.ts`, `hotfix.test.ts`, `src/git/finish/semver.test.ts` :: start | git provider and `FakeOrca` |
| `release-and-hotfix-flow#AC-2`, `#AC-3`, `#EC-3`, `#EC-4`, `#EC-5` | `release.test.ts`, `hotfix.test.ts`, `publish.test.ts` :: finish | tags are local after finish, pushed by publish only |
| `release-and-hotfix-flow#AC-4` | `semver.test.ts`, `release.test.ts`, `hotfix.test.ts` :: refusals | invalid SemVer, existing tag, existing local / remote branch |
| `init-git-config#AC-1..4`, `#EC-1..3` | `src/git/commands/config-init.test.ts` :: config init | temporary repository; result loaded by `loadGitConfig` |
| `follow-up-integrate-guard#AC-1` | `src/git/commands/integrate-delivery-findings.test.ts` :: foreign recorded branch | another topic, release, hotfix, other stage / bolt / intent, invalid name; nothing merged or removed |
| `follow-up-worktree-root#AC-1` | `src/git/config/config.test.ts` :: worktree_root | outside, inside, null, symlink, both providers |
| CLI registration | `src/git/cli.test.ts` :: help lists the new commands | |

No criterion is `manual`: Orca is covered by `FakeOrca`, the remote by a bare local repository and `pr_tool` by a
script; the real `gh` and the real `orca` binaries are not started by any test. A smoke run of `publish --confirm`
against a real forge is left to the human at CP-C.

## Properties

- `finish-intent-gate#AC-3`: For any set of changed paths, the docs mirror check SHALL report exactly the paths `docs/en/<p>` / `docs/ru/<p>` and `README.md` / `README.ru.md` whose counterpart is not in the set, and nothing else.
- `finish-intent-gate#AC-4`: For any added line that matches a forbidden pattern in a path outside the allowed paths, the scan SHALL report that path, its line number in the new file and the pattern; for a path inside the allowed paths it SHALL report nothing.
- `finish-intent-gate#EC-2`: For any combination of failing conditions, `intent finish` SHALL report every failing condition and SHALL write no file.
- `prepare-and-publish-pr#AC-2`: For any prepared state, `publish` without `--confirm` SHALL leave every ref of the repository and of the remote, the index and the files unchanged and SHALL print the commands that `--confirm` runs.
- `prepare-and-publish-pr#AC-4`: For any selector, `publish --confirm` SHALL push only refs outside `protected_branches` and SHALL open an MR/PR for every protected target.
- `prepare-and-publish-pr#EC-1`: For any title and body, reading a written MR/PR file SHALL return the same title, body, source and target.
- `release-and-hotfix-flow#AC-4`: For any string, `assertSemver` SHALL accept it if and only if it has the form `MAJOR.MINOR.PATCH` of non-negative integers without leading zeros.
- `init-git-config#AC-2`: For any valid combination of options, the file written by `config init` SHALL load through `loadGitConfig` to the values of the options.

## Security Surface

- Entry points: CLI arguments (`--intent`, `--release`, `--hotfix`, `--version`, `--name`, `--summary`, `--breaking`,
  `--verification`, `--commit-type`, `--forbidden-pattern`, `--style`, ...); `memory-bank/git.yaml` (`remote`,
  `base_branch`, `protected_branches`, `pr_tool`, `worktree_root`, `commit:` rules); frontmatter of `bolt.md`,
  `unit-brief.md`, `requirements.md` and of the MR/PR files; branch names, tags and file names of the repository; the
  diff text scanned by the pattern check; the output of `pr_tool`.
- Trust boundaries: ids, versions and names are validated (`assertIdentifier`, `validateSlug`, `assertSemver`,
  `assertRefName`) before they build a path, a ref or an argument; MR/PR file paths are built from validated parts
  only; a prepared file is read back with its `source` / `target` checked against the selector; recorded branches
  (`integrate`) are checked against the expected work branch name; `worktree_root` is confined to the parent
  directory of the repository; regular expressions of `forbidden_patterns` come from the repository and run on diff
  text (cost bounded by the size of the diff; invalid expressions are configuration errors).
- Sinks: `git push` (explicit refspecs, only `publish --confirm`), `git tag -a` / `git tag -d`, `git branch` / `git
  worktree add` through the providers, `pr_tool` (argv array, no shell, only `publish --confirm`), file writes below
  `memory-bank/` (atomic) and `memory-bank/git.yaml` (exclusive create), stdout / stderr. `pr_tool` is an executable
  chosen by the repository file; it runs only after `--confirm` and its exact command line is printed by the dry run
  (accepted residual risk, documented).
- Destructive operations: none besides the deletion of the tag created by the same run (rollback of a failed file
  write); no force push, no push to a protected branch, no branch deletion, no `reset`.
- Message injection: titles and bodies pass `assertValidMessage` (forbidden patterns of the project); free text goes
  into files and into one argv element, never into a shell line; the dry run quotes every element.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `owned_paths` of `bolt.md` | extended with `commands/integrate*.ts`, `config/config.ts`, `config/config.test.ts`, `cli.ts`, `cli.test.ts`, `test-helpers.ts` (paths under `integrations/specsmd/src/git/`) | integrate guard, `validateGitConfig` / `worktree_root`, registration in `gitCliSpec`, shared fixtures |
| `verification.stub_files` of `bolt.md` | the twelve files of "Scope" (set before `aidlc-gate init`) | the init snapshot must contain them (pitfall of git-cli-worktrees-87d7fac1) |

No other override: `max_rounds` 3, coverage thresholds 0.8 / 0.75 of the project file.

Out of scope by decision (recommended, stay deferred to a follow-up fix bolt): the low findings of
git-cli-commits-87d7fac1 f-002c01c38cf2 (merge without record is not finished by a rerun), f-59a8d1a5b5e9 (rerun after a
half-done removal), f-78bdd1d9c8a9 (MR/PR text refusal reported as commit message), f-90f222fd3c26 (stage-path file
staged as added then deleted), f-9899c9e15a01 (intent fallback aborts on an unreadable worktree), f-b9d29ae08e82 (no
rollback when the branch is not contained), f-bc8547cf6577 (removal error hides a successful integration),
f-c079ed54d236 (intent found on an unrelated tip reported as legacy), f-d27e74b16eb6 (unreadable work `bolt.md` drops the
provider), f-da6e99d23d11 (branch-tip read failures dropped in status) and f-deb8946ee8e1 (repro of f-8cf8aa0f22cb does
not isolate its case). Only the integrate guard (f-47e8296872f5, f-dd1e650bf393) and `worktree_root`
(f-d17382744bf2) are planned here.

## Domain Model

- MergeRequestFile: `{ source, target, title, body, tag? }` stored as Markdown with frontmatter; one file per target.
- Selector: topic (intent), release (version), hotfix (name); it fixes the source branch, the targets (`<base>` for a
  topic; `main` and `dev` for release and hotfix) and the file paths.
- Failure: `{ check, message, ... }` of the finish gate; the gate is a pure collection of failures, the command decides
  the exit code (3 when the list is not empty).
- Invariants:
  - nothing is pushed, tagged remotely or opened except by `publish --confirm`;
  - a refused `intent finish`, `pr prepare`, `release|hotfix start|finish` or `config init` leaves refs, worktrees and
    files as they were (the only network call is the initial `git fetch --prune`);
  - the targets `main` and `dev` are never a push destination of `publish`.
- Decisions of the plan (recommended, confirmed at CP-A):
  - the main branch of release and hotfix flows is `main` (as in `topic start --type hotfix`), the integration branch
    is `base_branch`;
  - `pr_tool` call shape: `gh`-style for every tool except `glab`; no other tool is special-cased;
  - MR/PR files are written but not committed; `publish` pushes the committed branch and reads the files from disk;
  - tags are annotated (`git tag -a`) and local until `publish --confirm`;
  - `config init` replaces list defaults by the given options (the built-in attribution patterns are not forced back).

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Decisions that constrain this bolt: `CLAUDE.md` sections 1-7,
intent requirements FR-10, FR-11, FR-12, FR-15, FR-19, FR-21 and A7, A8, the exit-code table `GIT_EXIT` (REFUSED 3,
INCOMPLETE 5, CONFLICT 6, CONFIG 7), the CP-C dispositions of git-cli-worktrees-87d7fac1 and git-cli-commits-87d7fac1
(follow-ups listed above) and the standing delegation of this bolt (recommended options recorded as `Egor Morozov`).
