---
stage: test
bolt: git-cli-foundation-87d7fac1
created: 2026-10-09T12:30:00Z
---

# Test Plan - git-cli

## Summary

8 test files (7 under `integrations/specsmd/src/git/`, plus the shared helper `src/git/test-helpers.ts`), 170 tests, 5
fast-check property tests (one of them traced to two criteria), 0 manual criteria. All 33 criteria of `vc-01-plan.md`
(after the FR-21 scope change) are covered. Tests are co-located with the planned modules; parameterized cases use
`it.each` with a `label` field so that test ids stay stable. CLI tests run `gitCliSpec` in process through `runCli`
against temporary repositories; `id check` tests use a bare local `origin` (content of `origin/dev` and remote branches
is pushed from a separate repository, so it is only visible after the fetch of the command); the fetch failure points
`origin` at a path that does not exist. No test needs network. The launcher test copies `bin/aidlc-git` into a
temporary repository with a stub `dist/bin/aidlc-git.js`, like `src/shared/launchers.test.ts`.

Red run (`npx vitest run src/git` from `integrations/specsmd`): 170 failed, 0 passed; 110 fail with the sentinel
`NotImplementedError`, 60 on an assertion (CLI tests against the empty command tree, missing launcher, missing
`memory-bank/git.yaml`, `exitCode` checks on the sentinel error, zero-valued `DEFAULT_GIT_CONFIG`). Property tests set
`includeErrorInReport` so the underlying sentinel or assertion appears in the failure report.

Interface choices fixed by the tests where the plan names only the function:

- `newIntentId(slug, random?)`: `random` has the contract of `crypto.randomBytes` (`(size) => Uint8Array`), called with 4.
- `validateSlug(slug)` returns the slug unchanged or throws an error with `exitCode` 2 whose message names the slug rule.
- `newBoltId` rejects with `exitCode` 3 for a legacy intent, an intent absent from `memory-bank/intents/` and a
  directory hash that differs from the `intent` key of `requirements.md`.
- `buildBranchName({ topic, stage, intent, bolt? }, config)` returns the name or throws an error with `exitCode` 3 whose
  message contains the ids to shorten; `classifyBranchName` returns `{ kind, topic, stage, segment, intent }` for work
  names (`segment` = bolt segment).
- `checkId(...)` takes `fetch?: boolean` (default true); a location string names its source: the `memory-bank/` path
  for the tree, `origin/dev` plus the path for the base, the branch name (`origin/<branch>` for remote branches) and the
  worktree path plus its branch for worktrees. Unit and story checks also search the units / stories directory of the
  intent in other local branches.
- CLI text output of `id new` is the id alone on stdout; `--json` puts command data under `result`
  (`result.status`, `result.locations` for `id check`) and refusals under `problems`. A rule violation in a CLI
  argument names the rule on the first stderr line.
- `GitConfig.commit` (`CommitRules`) holds the FR-21 rules; `commit.style` defaults to the text of `CLAUDE.md` section 2
  (checked by its wording "dry, strict and purely technical" and "Conventional Commits"); the removed top-level keys
  `commit_types` and `agent_mention_patterns` are rejected as unknown keys.
- Interpretation 5 (A8): the built-in default `commit.forbidden_patterns` are exactly the two attribution signature
  patterns `Co-[Aa]uthored-[Bb]y:` and `[Gg]enerated (with|by)`. The project-specific name patterns live only in
  `memory-bank/git.yaml`; `project-config.test.ts` checks them as a superset of the signature patterns with at least
  one further pattern, so no product name appears in test sources. Case-sensitivity and configured-name tests use the
  neutral name `AcmeBot` (`\bAcmeBot\b`, paths `ACMEBOT.md`, `.acmebot/settings.json`).

## Tests

- `integrations/specsmd/src/git/cli.test.ts` - `--help` and `id --help` command lists, usage errors (exit 2) for unknown subcommands and missing
  options, one JSON object with `ok`, `command`, `result` / `problems`, exit 3 outside a git repository
  (cli-entrypoint-and-exit-codes AC-1..AC-3, EC-1).
- `integrations/specsmd/src/git/launcher.test.ts` - `bin/aidlc-git` POSIX launcher, `bin` entry of `package.json`, arguments and exit code passed
  through to `dist/bin/aidlc-git.js` (cli-entrypoint-and-exit-codes AC-4).
- `integrations/specsmd/src/git/config/config.test.ts` - defaults including the `commit:` section and `worktree_root`, partial files, wrong types and
  unknown keys with their paths (also nested `commit.*` paths and the removed top-level keys), `merge_strategy`,
  `commit.convention`, `commit.scope` and invalid `commit.forbidden_patterns` (git-config-schema AC-1..AC-4).
- `integrations/specsmd/src/git/config/project-config.test.ts` - committed `memory-bank/git.yaml`: every key, every `commit:` key, bilingual header,
  `commit.forbidden_patterns` = signature patterns plus at least one further pattern, passes validation
  (git-config-schema AC-5).
- `integrations/specsmd/src/git/ids/ids.test.ts` - intent id generation, slug rules, bolt ids from the intent artifacts, legacy refusal, unit and
  story slugs, through the functions and `aidlc-git id new` (generate-hashed-ids AC-1..AC-5).
- `integrations/specsmd/src/git/ids/check.test.ts` - free, taken from each source and from all sources, pruned remote branches, fetch failure,
  unit and story scoping, ids only inside file contents (check-id-uniqueness AC-1..AC-5, EC-1).
- `integrations/specsmd/src/git/rules/branch-names.test.ts` - construction, inception and operations names, legacy bolt segment, length limit
  without truncation, classification of every kind, worktree directory name (build-and-validate-branch-names AC-1..AC-5).
- `integrations/specsmd/src/git/rules/commit-message.test.ts` - Conventional Commits subject with configured types, forbidden patterns in subject
  and body, default signature patterns (`Co-Authored-By:` / `Co-authored-by:`, `Generated with` / `Generated by`), git default merge messages, `commit.scope`, `commit.body_required`, no length rule, `language` / `style`
  not validated (validate-commit-messages AC-1..AC-7).
- `integrations/specsmd/src/git/test-helpers.ts` - in-process CLI runner, repository with a bare local remote, push from a separate repository,
  unreachable remote.

## Stubs

- `integrations/specsmd/src/shared/exit-codes.ts` - `GIT_EXIT` with the final table of the plan and `GitExitCode`.
- `integrations/specsmd/src/bin/aidlc-git.ts` - entry point `runMain(gitCliSpec)`.
- `integrations/specsmd/src/git/cli.ts` - `gitCliSpec` with name `aidlc-git`, `resultSchema: "aidlc-git-result/v1"` and an empty command tree.
- `integrations/specsmd/src/git/config/config.ts` - `GitConfig`, `CommitRules`, zero-valued `DEFAULT_GIT_CONFIG`, `GitConfigError` (exit 7),
  `loadGitConfig` raising `NotImplementedError`.
- `integrations/specsmd/src/git/ids/ids.ts` - `validateSlug`, `newIntentId`, `newBoltId`, `parseIntentId`, `boltSegment`, `ParsedIntentId`,
  `RandomBytes`, `NewBoltIdOptions`; bodies raise `NotImplementedError`.
- `integrations/specsmd/src/git/ids/check.ts` - `checkId`, `CheckIdOptions`, `CheckIdResult`, `IdKind`; body raises `NotImplementedError`.
- `integrations/specsmd/src/git/rules/branch-names.ts` - `buildBranchName`, `classifyBranchName`, `worktreeDirName`, `BranchSpec`,
  `BranchClassification`, `BranchKind`, `Stage`; bodies raise `NotImplementedError`.
- `integrations/specsmd/src/git/rules/commit-message.ts` - `validateCommitMessage`, `CommitMessageResult`; body raises `NotImplementedError`.

The stubs carry a file-level `no-unused-vars` suppression for their unused parameters; it is removed with the bodies.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "cli-entrypoint-and-exit-codes#AC-1":
    tests:
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes AC-1 --help exits 0 and prints the command list"
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes AC-1 id --help lists the subcommands new and check"
  "cli-entrypoint-and-exit-codes#AC-2":
    tests:
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes AC-2 an unknown subcommand exits 2 with the usage and the command list"
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes AC-2 'id new without --kind' exits 2 with the expected form"
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes AC-2 'id new without --slug' exits 2 with the expected form"
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes AC-2 'id check without --id' exits 2 with the expected form"
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes AC-2 'id check without --kind' exits 2 with the expected form"
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes AC-2 an unknown subcommand of id exits 2"
  "cli-entrypoint-and-exit-codes#AC-3":
    tests:
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes AC-3 a completed command prints one JSON object with ok, command and result"
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes AC-3 id check prints one JSON object whose result holds the status"
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes AC-3 a refusal prints one JSON object with ok false and problems"
  "cli-entrypoint-and-exit-codes#EC-1":
    tests:
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes EC-1 'id check' outside a git repository exits 3 with the reason"
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes EC-1 'id new --kind bolt' outside a git repository exits 3 with the reason"
      - "integrations/specsmd/src/git/cli.test.ts::aidlc-git > cli-entrypoint-and-exit-codes EC-1 outside a git repository with --json reports the reason under problems"
  "cli-entrypoint-and-exit-codes#AC-4":
    tests:
      - "integrations/specsmd/src/git/launcher.test.ts::aidlc-git launcher > cli-entrypoint-and-exit-codes AC-4 bin/aidlc-git is an executable POSIX sh script"
      - "integrations/specsmd/src/git/launcher.test.ts::aidlc-git launcher > cli-entrypoint-and-exit-codes AC-4 the package bin entry aidlc-git points to dist/bin/aidlc-git.js"
      - "integrations/specsmd/src/git/launcher.test.ts::aidlc-git launcher > cli-entrypoint-and-exit-codes AC-4 the launcher starts dist/bin/aidlc-git.js with arguments and exit code unchanged"
  "git-config-schema#AC-1":
    tests:
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-1 without memory-bank/git.yaml the documented defaults apply"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-1 DEFAULT_GIT_CONFIG holds the documented defaults"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-1 commit.style defaults to the text of section 2 of the project instructions"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-1 missing keys of a partial commit section take the defaults"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-1 worktree_root defaults to the parent directory of the work tree"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-1 missing keys of a partial file take the defaults"
  "git-config-schema#AC-2":
    tests:
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-2 a wrong type and an unknown key exit 7 listing the path of every error"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-2 errors inside the commit section are listed with their nested paths"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-2 the removed top-level key 'commit_types' is an unknown key"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-2 the removed top-level key 'agent_mention_patterns' is an unknown key"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-2 a command run with an invalid file exits 7 and prints every path"
  "git-config-schema#AC-3":
    tests:
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-3 merge_strategy squash exits 7"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-3 merge_strategy rebase exits 7"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-3 merge_strategy ff-only exits 7"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-3 merge_strategy no-ff is accepted"
  "git-config-schema#AC-4":
    tests:
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-4 'commit.convention angular' exits 7 naming the key"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-4 'commit.scope forbidden' exits 7 naming the key"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-4 'an invalid regular expression in comm…' exits 7 naming the key"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-4 commit.scope required is accepted"
      - "integrations/specsmd/src/git/config/config.test.ts::loadGitConfig > git-config-schema AC-4 commit.scope optional is accepted"
  "git-config-schema#AC-5":
    tests:
      - "integrations/specsmd/src/git/config/project-config.test.ts::memory-bank/git.yaml > git-config-schema AC-5 the file exists with every key and schema aidlc-git/v1"
      - "integrations/specsmd/src/git/config/project-config.test.ts::memory-bank/git.yaml > git-config-schema AC-5 the commit section holds every commit rule key"
      - "integrations/specsmd/src/git/config/project-config.test.ts::memory-bank/git.yaml > git-config-schema AC-5 commit.forbidden_patterns holds the signature patterns and further project patterns"
      - "integrations/specsmd/src/git/config/project-config.test.ts::memory-bank/git.yaml > git-config-schema AC-5 the file starts with a bilingual header comment"
      - "integrations/specsmd/src/git/config/project-config.test.ts::memory-bank/git.yaml > git-config-schema AC-5 the file passes validation"
  "check-id-uniqueness#AC-1":
    tests:
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-1 an id absent everywhere is free"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-1 id check exits 0 and prints free"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-1 a remote branch deleted on the remote is pruned and not reported"
  "check-id-uniqueness#AC-2":
    tests:
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-2 an intent in memory-bank of the current tree is taken"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-2 an uncommitted intent directory of the current tree is taken"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-2 an intent only in origin/dev is taken after the fetch"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-2 a local branch name with the id as a segment is taken"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-2 a remote branch name pushed by another clone is taken after the fetch"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-2 a worktree branch is taken and reported with the worktree path"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-2 every location is reported when the id is in all sources"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-2 id check exits 4 taken with the locations in the JSON result"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-2 a bolt is taken by a work branch whose bolt segment and intent match"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-2 a bolt in memory-bank/bolts of the current tree is taken"
  "check-id-uniqueness#AC-3":
    tests:
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-3 a failed fetch with the id absent elsewhere is incomplete with a warning"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-3 a failed fetch still checks the other sources"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-3 id check exits 5 incomplete and logs a warning on stderr"
  "check-id-uniqueness#AC-4":
    tests:
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-4 a unit in the units directory of the intent in the tree is taken"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-4 a unit only in the units directory of the intent in origin/dev is taken"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-4 a unit only in the units directory of the intent on another branch is taken"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-4 the same unit of another intent, a bolt path and a branch name segment are not searched"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-4 id check --kind unit --intent exits 4 for a unit of that intent"
  "check-id-uniqueness#AC-5":
    tests:
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-5 a story in the stories directory of the unit is taken"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-5 a story only in origin/dev of the unit is taken"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-5 the same story of another unit or intent and a branch name segment are not searched"
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness AC-5 id check --kind story --intent --unit exits 4 for a story of that unit"
  "check-id-uniqueness#EC-1":
    tests:
      - "integrations/specsmd/src/git/ids/check.test.ts::checkId > check-id-uniqueness EC-1 an id only inside file contents and commit messages is not reported"
  "generate-hashed-ids#AC-1":
    tests:
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-1 two intent ids for the same slug differ and match ^git-workflow-[0-9a-f]{8}$"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-1 the hash is the lowercase hex of 4 random bytes"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-1 property: newIntentId returns <slug>-<8 hex> and parseIntentId returns the slug"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-1 id new --kind intent twice prints two different ids"
  "generate-hashed-ids#AC-3":
    tests:
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 validateSlug rejects '001-x' with exit 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 validateSlug rejects 'Foo' with exit 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 validateSlug rejects 'a--b' with exit 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 validateSlug rejects 'an empty slug' with exit 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 validateSlug rejects '-a' with exit 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 validateSlug rejects 'a-' with exit 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 validateSlug rejects 'a_b' with exit 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 validateSlug rejects 'a space' with exit 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 validateSlug rejects '../x' with exit 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 validateSlug rejects 'a/b' with exit 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 an intent slug that already ends with an 8-hex hash is rejected with exit 2"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 property: any string outside ^[a-z0-9]+(-[a-z0-9]+)*$ is rejected"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-3 id new with slug 'intent 001-x' exits 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-3 id new with slug 'intent Foo' exits 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-3 id new with slug 'intent a--b' exits 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-3 id new with slug 'intent empty' exits 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-3 id new with slug 'unit Foo' exits 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-3 id new with slug 'story a--b' exits 2 naming the slug rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-3 id new --kind bolt with invalid 'unit Foo' exits 2 naming the rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-3 id new --kind bolt with invalid 'slug 001-x' exits 2 naming the rule"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-3 id new --kind bolt with invalid 'intent ../x' exits 2 naming the rule"
  "generate-hashed-ids#AC-4":
    tests:
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-4 parseIntentId reports an id without hash as legacy"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-4 newBoltId for the legacy intent verification-agents is refused with exit 3"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-4 id new --kind bolt for a legacy intent exits 3 and prints no id"
  "generate-hashed-ids#AC-2":
    tests:
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-2 boltSegment drops the intent hash and keeps legacy bolt ids whole"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-2 newBoltId returns git-cli-naming-87d7fac1 for intent git-workflow-87d7fac1"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-2 id new --kind bolt prints git-cli-naming-87d7fac1"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-2 the intent hash must equal the intent key of requirements.md"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-2 an intent absent from memory-bank/intents is refused with exit 3"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-2 property: a bolt id ends with the intent hash and boltSegment is <unit>-<slug>"
  "generate-hashed-ids#AC-5":
    tests:
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-5 validateSlug returns the valid slug git-cli unchanged"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-5 validateSlug returns the valid slug parse-input unchanged"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-5 validateSlug returns the valid slug a unchanged"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-5 validateSlug returns the valid slug x2-y3 unchanged"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-5 id new --kind 'unit' returns the validated slug 'git-cli' unchanged"
      - "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-5 id new --kind 'story' returns the validated slug 'parse-input' unchanged"
  "build-and-validate-branch-names#AC-1":
    tests:
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-1 the construction name of bolt git-cli-naming-87d7fac1"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-1 the worktree directory of the git provider replaces / with -"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-1 property: classifying a built name returns kind work with the same parts and the hash once at the end"
  "build-and-validate-branch-names#AC-2":
    tests:
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-1 property: classifying a built name returns kind work with the same parts and the hash once at the end"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-2 the 'inception' name is <topic>--'inception'--<intent-id>"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-2 the 'operations' name is <topic>--'operations'--<intent-id>"
  "build-and-validate-branch-names#AC-3":
    tests:
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-3 a legacy bolt id 'of a legacy intent' is the full segment"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-3 a legacy bolt id 'without the hash of a hashed intent' is the full segment"
  "build-and-validate-branch-names#AC-4":
    tests:
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-4 a name one character over name_max_length is refused with exit 3 naming the ids"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-4 the default limit of 120 refuses a long inception name without truncating it"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-4 property: a name over the limit is refused and no returned name exceeds the limit"
  "build-and-validate-branch-names#AC-5":
    tests:
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'main' is classified as 'protected'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'dev' is classified as 'protected'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'feature/x' is classified as 'topic'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'fix/memory-ttl' is classified as 'topic'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'feature/x--construction--a--b-87d7fac1' is classified as 'work'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'feature/x--inception--b-87d7fac1' is classified as 'work'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'release/1.2.0' is classified as 'release'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'hotfix/broken-login' is classified as 'hotfix'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'foo/x' is classified as 'invalid'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'feature/X' is classified as 'invalid'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'feature/x--build--y' is classified as 'invalid'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'release/next' is classified as 'invalid'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'hotfix/Broken' is classified as 'invalid'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'feature/x--construction--a' is classified as 'invalid'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 'feature' is classified as 'invalid'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 '' is classified as 'invalid'"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 a work name is split into topic, stage, bolt segment and intent"
      - "integrations/specsmd/src/git/rules/branch-names.test.ts::classifyBranchName > build-and-validate-branch-names AC-5 protected names come from protected_branches"
  "validate-commit-messages#AC-1":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-1 the stage commit subject passes"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-1 'a body listing changed paths' passes"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-1 'a breaking change marker' passes"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-1 'a merge with the merge type' passes"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-1 language and style of the commit rules are not validated"
  "validate-commit-messages#AC-2":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-2 a subject with 'no type' fails naming the rule"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-2 a subject with 'the unknown type feature' fails naming the rule"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-2 a subject with 'the unknown type Docs in another case' fails naming the rule"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-2 a subject with 'an empty summary' fails naming the rule"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-2 a type outside the configured commit.types fails"
  "validate-commit-messages#AC-3":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 a configured name pattern is case-sensitive and keeps project file names valid"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 a message with 'Co-Authored-By trailer' fails naming the pattern"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 a message with 'Generated with footer' fails naming the pattern"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 a message with 'generated by footer' fails naming the pattern"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 a message with 'a configured name in the body' fails naming the pattern"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 a message with 'a configured name in the subject' fails naming the pattern"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 the default forbidden patterns reject 'a Co-Authored-By trailer'"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 the default forbidden patterns reject 'a Co-authored-by trailer'"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 the default forbidden patterns reject 'a Generated with line'"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 the default forbidden patterns reject 'a Generated by line'"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 the default forbidden patterns accept a message without signatures"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 a configured pattern is applied and matched case-sensitively"
  "validate-commit-messages#AC-4":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-4 a default git merge message 'into a branch' fails naming the merge form"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-4 a default git merge message 'without a target' fails naming the merge form"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-4 a default git merge message 'of a remote-tracking branch' fails naming the merge form"
  "validate-commit-messages#AC-5":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-5 with commit.scope required a subject without scope fails naming the rule"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-5 with commit.scope optional the same subject passes"
  "validate-commit-messages#AC-6":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-6 with commit.body_required a message with 'only a subject' fails naming the rule"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-6 with commit.body_required a message with 'a subject and a blank line' fails naming the rule"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-6 with commit.body_required a message with 'a subject and whitespace lines' fails naming the rule"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-6 with commit.body_required a message with a body passes"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-6 without commit.body_required a subject alone passes"
  "validate-commit-messages#AC-7":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-7 a 500-character subject passes"
      - "integrations/specsmd/src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-7 a long body with long lines passes"
properties:
  - { ref: "build-and-validate-branch-names#AC-2", test: "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-1 property: classifying a built name returns kind work with the same parts and the hash once at the end" }
  - { ref: "generate-hashed-ids#AC-1", test: "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-1 property: newIntentId returns <slug>-<8 hex> and parseIntentId returns the slug" }
  - { ref: "generate-hashed-ids#AC-3", test: "integrations/specsmd/src/git/ids/ids.test.ts::ids without a repository > generate-hashed-ids AC-3 property: any string outside ^[a-z0-9]+(-[a-z0-9]+)*$ is rejected" }
  - { ref: "generate-hashed-ids#AC-2", test: "integrations/specsmd/src/git/ids/ids.test.ts::ids in a repository > generate-hashed-ids AC-2 property: a bolt id ends with the intent hash and boltSegment is <unit>-<slug>" }
  - { ref: "build-and-validate-branch-names#AC-1", test: "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-1 property: classifying a built name returns kind work with the same parts and the hash once at the end" }
  - { ref: "build-and-validate-branch-names#AC-4", test: "integrations/specsmd/src/git/rules/branch-names.test.ts::buildBranchName > build-and-validate-branch-names AC-4 property: a name over the limit is refused and no returned name exceeds the limit" }
  - { ref: "validate-commit-messages#AC-7", test: "integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage over any length > validate-commit-messages AC-7 property: a valid subject and body of any length pass" }
extensions:
  "f-11b38adc5351":
    tests:
      - "integrations/specsmd/src/git/ids/check-findings.test.ts::id check of a hashed bolt without --intent > check-id-uniqueness AC-2 checkId finds the work branch of a hashed bolt from the hash of the bolt id"
      - "integrations/specsmd/src/git/ids/check-findings.test.ts::id check of a hashed bolt without --intent > check-id-uniqueness AC-2 aidlc-git id check --kind bolt without --intent exits 4 with the work branch"
    epoch: 2
  "f-13c0dd630326":
    tests:
      - "integrations/specsmd/src/git/ids/check-findings.test.ts::id check of a hashed bolt without --intent > check-id-uniqueness AC-2 checkId finds the work branch of a hashed bolt from the hash of the bolt id"
      - "integrations/specsmd/src/git/ids/check-findings.test.ts::id check of a hashed bolt without --intent > check-id-uniqueness AC-2 aidlc-git id check --kind bolt without --intent exits 4 with the work branch"
    epoch: 2
  "f-1bcc1dd15262":
    tests:
      - "integrations/specsmd/src/git/rules/branch-names-findings.test.ts::classifyBranchName with a repeated intent hash > build-and-validate-branch-names AC-5 a construction 'example name repeating the hash' is invalid"
      - "integrations/specsmd/src/git/rules/branch-names-findings.test.ts::classifyBranchName with a repeated intent hash > build-and-validate-branch-names AC-5 a construction 'short name repeating the hash' is invalid"
    epoch: 2
  "f-dd06abcb5e17":
    tests:
      - "integrations/specsmd/src/git/cli-findings.test.ts::aidlc-git outside a git repository > cli-entrypoint-and-exit-codes EC-1 'id new --kind intent' exits 3 with the reason and prints no id"
      - "integrations/specsmd/src/git/cli-findings.test.ts::aidlc-git outside a git repository > cli-entrypoint-and-exit-codes EC-1 'id new --kind unit' exits 3 with the reason and prints no id"
      - "integrations/specsmd/src/git/cli-findings.test.ts::aidlc-git outside a git repository > cli-entrypoint-and-exit-codes EC-1 'id new --kind story' exits 3 with the reason and prints no id"
    epoch: 2
  "f-9d8ef442eba3":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with the scissors line > validate-commit-messages AC-3 the verbose diff below the scissors line is not matched against forbidden patterns"
      - "integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with the scissors line > validate-commit-messages AC-6 with commit.body_required a diff below the scissors line is not a body"
    epoch: 2
  "f-bc2704a9d5da":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage over any length > validate-commit-messages AC-7 property: a valid subject and body of any length pass"
    epoch: 2
  "f-e09e4bf29a0d":
    tests:
      - "integrations/specsmd/src/git/launcher-findings.test.ts::aidlc-git launcher without a build > cli-entrypoint-and-exit-codes AC-4 a missing dist exits 1 (GIT_EXIT.ERROR) with the npm ci hint on stderr"
    epoch: 2
  "f-c9c0c0127be3":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with commented body lines > validate-commit-messages AC-3 'a # Co-Authored-By line' in the body fails because git commit -m keeps it"
      - "integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with commented body lines > validate-commit-messages AC-3 'a # line with a configured name' in the body fails because git commit -m keeps it"
    epoch: 2
  "f-df0cdd7c1f13":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with leading blank lines > validate-commit-messages AC-1 'one blank line' before the subject: the first non-blank line is the subject"
      - "integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with leading blank lines > validate-commit-messages AC-1 'three blank lines and a body' before the subject: the first non-blank line is the subject"
      - "integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with leading blank lines > validate-commit-messages AC-1 'a whitespace-only line' before the subject: the first non-blank line is the subject"
    epoch: 2
```

## Properties

- `generate-hashed-ids#AC-1`: for any valid slug, `newIntentId` returns `<slug>-<8 lowercase hex>` and `parseIntentId`
  returns the slug - `ids.test.ts`; generator: kebab-case slugs whose first segment starts with a letter and whose last
  segment is not an 8-hex hash.
- `generate-hashed-ids#AC-2`: for any intent id, unit slug and bolt slug, `newBoltId` returns `<unit>-<slug>-<hash>` and
  `boltSegment` returns `<unit>-<slug>` - `ids.test.ts`; generator: same slugs, 8-hex hashes, intents written to a
  temporary repository.
- `generate-hashed-ids#AC-3`: any string outside `^[a-z0-9]+(-[a-z0-9]+)*$` is rejected with exit 2 - `ids.test.ts`;
  generator: arbitrary strings and near-miss strings over `[a-zA-Z0-9 _./-]`.
- `build-and-validate-branch-names#AC-1`, `#AC-2`: classifying a built name returns kind `work` with the same parts and
  the hash occurs once, at the end - `branch-names.test.ts`; generator: `feature` / `fix` topics, all three stages,
  hashed intents and bolts.
- `build-and-validate-branch-names#AC-4`: a name over `name_max_length` is refused with exit 3 and no returned name
  exceeds the limit - `branch-names.test.ts`; generator: same parts, limits 20..90.
- `validate-commit-messages#AC-7` (extension, epoch 2): for any valid subject and body of any length,
  `validateCommitMessage` returns `{ ok: true, problems: [] }` - `commit-message-findings.test.ts`; generator: configured
  types, kebab-case scopes, summaries of 1..20000 words and bodies of 0..1000 lines up to 4000 characters over an
  alphabet that cannot spell a forbidden pattern.

## Manual Criteria

none

## Extensions

Round 1, phase `extending-tests`: 16 tests in 5 new files; the locked test files are unchanged. 15 tests fail on an
assertion against the current code; the property test for `f-bc2704a9d5da` passes (regression test).

- `f-11b38adc5351` (epoch 2): id check --kind bolt without --intent misses the work branch of the bolt
  - `integrations/specsmd/src/git/ids/check-findings.test.ts::id check of a hashed bolt without --intent > check-id-uniqueness AC-2 checkId finds the work branch of a hashed bolt from the hash of the bolt id`
  - `integrations/specsmd/src/git/ids/check-findings.test.ts::id check of a hashed bolt without --intent > check-id-uniqueness AC-2 aidlc-git id check --kind bolt without --intent exits 4 with the work branch`
- `f-13c0dd630326` (epoch 2): id check --kind bolt without --intent misses the work branch of the bolt (hash of the bolt id not used)
  - `integrations/specsmd/src/git/ids/check-findings.test.ts::id check of a hashed bolt without --intent > check-id-uniqueness AC-2 checkId finds the work branch of a hashed bolt from the hash of the bolt id`
  - `integrations/specsmd/src/git/ids/check-findings.test.ts::id check of a hashed bolt without --intent > check-id-uniqueness AC-2 aidlc-git id check --kind bolt without --intent exits 4 with the work branch`
- `f-1bcc1dd15262` (epoch 2): Classifier accepts work names that repeat the intent hash in the bolt segment
  - `integrations/specsmd/src/git/rules/branch-names-findings.test.ts::classifyBranchName with a repeated intent hash > build-and-validate-branch-names AC-5 a construction 'example name repeating the hash' is invalid`
  - `integrations/specsmd/src/git/rules/branch-names-findings.test.ts::classifyBranchName with a repeated intent hash > build-and-validate-branch-names AC-5 a construction 'short name repeating the hash' is invalid`
- `f-dd06abcb5e17` (epoch 2): id new for intent, unit and story succeeds outside a git repository
  - `integrations/specsmd/src/git/cli-findings.test.ts::aidlc-git outside a git repository > cli-entrypoint-and-exit-codes EC-1 'id new --kind intent' exits 3 with the reason and prints no id`
  - `integrations/specsmd/src/git/cli-findings.test.ts::aidlc-git outside a git repository > cli-entrypoint-and-exit-codes EC-1 'id new --kind unit' exits 3 with the reason and prints no id`
  - `integrations/specsmd/src/git/cli-findings.test.ts::aidlc-git outside a git repository > cli-entrypoint-and-exit-codes EC-1 'id new --kind story' exits 3 with the reason and prints no id`
- `f-9d8ef442eba3` (epoch 2): Verbose commit diff below the scissors line is validated as the body
  - `integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with the scissors line > validate-commit-messages AC-3 the verbose diff below the scissors line is not matched against forbidden patterns`
  - `integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with the scissors line > validate-commit-messages AC-6 with commit.body_required a diff below the scissors line is not a body`
- `f-bc2704a9d5da` (epoch 2): No property test for "subject and body of any length pass" - regression test, not a repro: passes against the current code (the finding is a missing test, not a defect of the validator)
  - `integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage over any length > validate-commit-messages AC-7 property: a valid subject and body of any length pass`
- `f-e09e4bf29a0d` (epoch 2): Launcher exit 5 for a missing build equals GIT_EXIT.INCOMPLETE
  - `integrations/specsmd/src/git/launcher-findings.test.ts::aidlc-git launcher without a build > cli-entrypoint-and-exit-codes AC-4 a missing dist exits 1 (GIT_EXIT.ERROR) with the npm ci hint on stderr`
- `f-c9c0c0127be3` (epoch 2): Commented body lines skip forbidden-pattern check but git -m keeps them
  - `integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with commented body lines > validate-commit-messages AC-3 'a # Co-Authored-By line' in the body fails because git commit -m keeps it`
  - `integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with commented body lines > validate-commit-messages AC-3 'a # line with a configured name' in the body fails because git commit -m keeps it`
- `f-df0cdd7c1f13` (epoch 2): Subject is the raw first line, leading blank lines fail validation
  - `integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with leading blank lines > validate-commit-messages AC-1 'one blank line' before the subject: the first non-blank line is the subject`
  - `integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with leading blank lines > validate-commit-messages AC-1 'three blank lines and a body' before the subject: the first non-blank line is the subject`
  - `integrations/specsmd/src/git/rules/commit-message-findings.test.ts::validateCommitMessage with leading blank lines > validate-commit-messages AC-1 'a whitespace-only line' before the subject: the first non-blank line is the subject`
