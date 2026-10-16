# Git workflow

[Русский](../../ru/git/workflow.md)

## 1. Purpose

This guide describes the git lifecycle of an intent in this repository: which branches and worktrees exist, which
`aidlc-git` command creates each of them, how work reaches the topic branch and `dev`, and how releases and hotfixes are
published. Every git operation of the AI-DLC flow runs through the deterministic `aidlc-git` command; the project
rules for commits, branches and identifiers are applied by the command, by the Bash guard and by the repository git hooks. The commands
are listed in [Command reference](cli.md), the keys of `memory-bank/git.yaml` in [Configuration](configuration.md), the
guard rules and the repository hooks in [Guard rules and repository hooks](hooks.md).

## 2. Overview

```text
main                      releases only
dev                       integration
 └─ feature/rag-indexer                                          topic branch, one intent
     ├─ feature/rag-indexer--inception--rag-indexing-87d7fac1                      inception
     ├─ feature/rag-indexer--construction--indexer-core-chunking--rag-indexing-87d7fac1   one per bolt
     └─ feature/rag-indexer--operations--rag-indexing-87d7fac1                     operations
```

| Rule | Value |
|------|-------|
| Long-lived branches | `main` (releases), `dev` (integration); no commits, merges, rebases, resets or pushes on them |
| Topic branch | `<type>/<name>`, `<type>` is `feature`, `fix` or `hotfix`; created from `<remote>/dev` (`<remote>/main` for `hotfix`); one topic branch holds one intent |
| Work branch | `<topic>--<stage>[--<bolt-segment>]--<intent-id>`; created from the tip of the topic branch, each in its own worktree |
| Work branch into topic branch | Local `git merge --no-ff` by `aidlc-git integrate` (default) or an MR/PR (`bolt_integration: pr`) |
| Topic branch into `dev`, `release/*` and `hotfix/*` into `main` and `dev` | Always an MR/PR |
| Push and MR/PR | Only `aidlc-git publish --confirm`, run by the developer |

## 3. Identifiers and branch names

### 3.1 Id format

Ids are symbolic kebab-case slugs matching `^[a-z0-9]+(-[a-z0-9]+)*$`; ordinal prefixes such as `001-` are rejected. The ids
of an intent and of a bolt carry the hash of the intent, so they can be created independently in different branches
without collisions.

| Kind | Format | Example |
|------|--------|---------|
| Intent | `<intent-slug>-<hash>`, `<hash>` is 8 lowercase hex characters from 4 random bytes | `rag-indexing-87d7fac1` |
| Unit | `<unit-slug>`, no hash | `indexer-core` |
| Bolt | `<unit-slug>-<bolt-slug>-<intent-hash>`, the hash is read from the intent artifacts | `indexer-core-chunking-87d7fac1` |
| Story | `<story-slug>.md`, no hash | `chunk-markdown-files.md` |

Ids of earlier intents without a hash (for example `verification-agents`) stay valid; readers accept them, report them as
legacy and no command generates them. Branch names are derived from ids and are never parsed back into ids; the mapping
from an id to a branch and a worktree is stored in the artifacts (section 5).

Generate and check ids before creating any artifact:

```sh
aidlc-git id new --kind intent --slug rag-indexing
aidlc-git id check --kind intent --id rag-indexing-87d7fac1
aidlc-git id new --kind bolt --intent rag-indexing-87d7fac1 --unit indexer-core --slug chunking
aidlc-git id check --kind bolt --id indexer-core-chunking-87d7fac1 --intent rag-indexing-87d7fac1
```

`id check` looks for the id in `memory-bank/` of the current tree, in `<remote>/<base>` (`git ls-tree`), in the trees of
local and remote branches, in branch names and in the branch names of worktrees, after `git fetch --prune`. It exits `0`
when the id is free, `4` when it is taken (every location is printed) and `5` when the check is incomplete (for example the
fetch failed; the remaining sources are still checked and a warning is logged).

### 3.2 Branch names

One function builds branch names from ids and one pattern validates them; the Bash guard and the repository hooks use the
same pattern.

| Branch | Name |
|--------|------|
| Topic | `<type>/<name>`, `<name>` is chosen by the developer in kebab-case, for example `feature/rag-indexer` |
| Inception | `<topic>--inception--<intent-id>` |
| Construction | `<topic>--construction--<bolt-segment>--<intent-id>`, `<bolt-segment>` is the bolt id without the intent hash (`<unit-slug>-<bolt-slug>`) |
| Operations | `<topic>--operations--<intent-id>` |
| Release | `release/<major>.<minor>.<patch>` |
| Hotfix | `hotfix/<name>` |

The hash appears exactly once, at the end of a work branch name, as part of the intent id. A bolt of a legacy intent uses
the whole bolt id as the segment. The separator `--` is mandatory: git cannot hold both `feature/x` and `feature/x/...`.
A generated name longer than `name_max_length` (default `120`) is refused with the ids to shorten; names are never
truncated.

Example: bolt `git-cli-naming-87d7fac1` of intent `git-workflow-87d7fac1` in topic `feature/git-workflow` is developed in
`feature/git-workflow--construction--git-cli-naming--git-workflow-87d7fac1`.

## 4. Worktree providers

Every work branch lives in its own worktree. The provider is chosen per command run from `worktree_provider` in
`memory-bank/git.yaml`.

| Provider | Used when | Behavior |
|----------|-----------|----------|
| `orca` | `worktree_provider: orca` (default) and `orca status` reports a reachable runtime | `orca worktree create --name <branch> --base-branch <base> --parent-worktree branch:<parent>`; the worktree is visible and linked in Orca |
| `git` | `worktree_provider: git`, an unreachable Orca runtime, or an Orca `create` that fails before a worktree exists | `git worktree add -b <branch> <worktree_root>/<branch with "/" replaced by "-"> <base>` |

Orca behavior that the command accounts for:

- Orca ignores the requested branch name: it prefixes the account name and replaces `/` and `--` with `-`. After the
  create, the command renames the branch to the name required by the naming rules (`git branch -m`). The rename is done
  only when the checked-out branch of the returned path has no own commits and its head equals the expected base commit;
  otherwise the command stops with exit code `3` and changes nothing further. The actual worktree path returned by Orca is
  recorded; the "`/` to `-`" directory rule applies to the git provider only.
- `orca worktree rm` deletes the worktree and its branch. The command calls it only after
  `git merge-base --is-ancestor <branch> <topic>` succeeds, and removes a leftover branch with `git branch -D` afterwards.
- `orca worktree rm` returns before the removal is finished. The command waits until `git worktree list` no longer
  shows the path (up to 30 s); on timeout it refuses with exit code `3` and keeps the branch. A branch that Orca deleted
  in the meantime is not an error.
- The reply shape of `orca worktree create --json` is checked against a recorded real reply
  (`integrations/specsmd/testdata/orca/worktree-create-reply.json`). With `AIDLC_GIT_LIVE_ORCA=1` and a reachable Orca
  runtime, `orca-live.test.ts` creates a real worktree, checks the branch rename and the recorded path, and removes it;
  without the variable or without Orca the test is skipped.
- When Orca is unreachable or disabled, the fallback to git is logged with the reason: as a warning when
  `worktree_provider` is `orca`, as information when it is `git`. A failed verification of an Orca result is never
  replaced by the git provider; an Orca `create` with an unknown outcome is not retried either.
- A worktree is always removed by the provider that created it (`provider` in the recorded state), independent of the
  current configuration.

`worktree_root` (default: the parent directory of the current work tree) applies to the git provider; it must stay inside
the parent directory of the repository.

## 5. Recorded state

The mapping from ids to branches and worktrees is stored in the frontmatter of the artifacts and read from there.

| File | Key `git:` | Content |
|------|------------|---------|
| `memory-bank/intents/<intent-id>/requirements.md` | `topic_branch`, `base_branch`, `topic_worktree`, `inception_branch`, `inception_worktree`, `operations_branch`, `operations_worktree`, `provider`, `inception_provider`, `operations_provider`, `inception_integrated_commit`, `operations_integrated_commit` | Topic and stage branches of the intent |
| `memory-bank/bolts/<bolt-id>/bolt.md` | `provider`, `branch`, `worktree`, `base_commit`, `integrated_commit` | Work branch of the bolt, the topic tip at its creation and the merge commit of the integration |
| `memory-bank/intents/<intent-id>/inception-log.md`, `operations-log.md`, `units/<unit>/construction-log.md` | table `Timestamp, Event, Branch, Worktree, Commit` | Events `branch-created`, `bolt-integrated`, `stage-integrated` |

Writes are atomic and keep all other keys of the frontmatter unchanged. Artifacts without a `git:` block are legacy: they
are reported as such by `aidlc-git status` and are not backfilled. `aidlc-gate init` uses `git.base_commit` of
`bolt.md` as the base of the verification loop and refuses when `HEAD` does not descend from it or when the checked-out
branch differs from `git.branch`; a bolt without a `git:` block keeps the previous behavior (see
[Verified construction loop](../verification/loop.md)).

`aidlc-git status [--intent <intent-id>]` lists the topic branch, the stage branches and the bolts with their provider,
branch, worktree and state: `integrated`, `unmerged`, `missing` (a recorded branch or worktree is absent), `legacy` or
`unknown`.

## 6. Lifecycle of an intent

All commands run from the directory shown in the "Where" column. Work in a stage always continues in the worktree that the
start command prints.

| Step | Command | Where | Result |
|------|---------|-------|--------|
| 1. Topic and inception | `aidlc-git topic start` | any worktree of the repository | topic branch, topic worktree, inception branch and worktree |
| 2. Inception commits | `aidlc-git commit --stage inception` | inception worktree | commit of the intent directory |
| 3. Inception integration | `aidlc-git integrate --stage inception` | topic worktree | `--no-ff` merge into the topic branch, inception branch and worktree removed |
| 4. Bolt start | `aidlc-git bolt start` | any worktree | bolt branch and worktree from the topic tip |
| 5. Bolt commits and completion | `aidlc-git commit`, `bolt-complete.cjs` | bolt worktree | stage and completion commits |
| 6. Bolt integration | `aidlc-git integrate --bolt` | topic worktree | `--no-ff` merge into the topic branch, bolt branch and worktree removed |
| 7. Operations | `aidlc-git stage start --stage operations`, `commit`, `integrate --stage operations` | operations or topic worktree | operations branch merged into the topic branch |
| 8. Intent finish | `aidlc-git intent finish` | topic worktree | completion checks, MR/PR file of the topic branch |
| 9. Publish | `aidlc-git publish --intent --confirm` | topic worktree, by the developer | push of the topic branch and the MR/PR to `dev` |

### 6.1 Topic start (inception)

```sh
aidlc-git id new --kind intent --slug rag-indexing
aidlc-git id check --kind intent --id rag-indexing-87d7fac1
aidlc-git topic start --type feature --name rag-indexer --intent rag-indexing-87d7fac1
```

`topic start` runs `git fetch --prune <remote>`, creates the topic branch from `<remote>/<base_branch>`
(`<remote>/main` for `--type hotfix`) without touching the local `dev` or `main`, creates the topic worktree, then the
inception branch and worktree from the topic branch. It refuses when the topic branch, the inception branch or a worktree
path already exists, and when the fetch fails (exit code `5`, nothing created). When the inception branch cannot be created,
the topic branch and its worktree are removed again. It writes the `git:` block of `requirements.md` and the `branch-created`
events of `inception-log.md` in the inception worktree.

The inception skills (intent-create, requirements, units, story-create, bolt-plan, review) call `id new`, `id check` and
`commit` at their steps. Commit the artifacts of the stage from the inception worktree:

```sh
aidlc-git commit --intent rag-indexing-87d7fac1 --stage inception --summary "Add requirements and units of the indexer"
```

`commit` stages only the paths of the stage (the intent directory) and commits them on the recorded branch with a message
built from the staged diff (section 7). It refuses on protected branches, on a branch that is not the recorded branch, and
when there is nothing to commit; changes outside the stage paths are left uncommitted and reported as a warning.

After the review, integrate the inception branch from the topic worktree (section 6.4):

```sh
aidlc-git integrate --intent rag-indexing-87d7fac1 --stage inception --summary "Integrate the reviewed inception artifacts"
```

### 6.2 Construction

```sh
aidlc-git bolt start indexer-core-chunking-87d7fac1
```

`bolt start` reads the planned `bolt.md` at the tip of the topic branch and creates the work branch and worktree from that
tip. It refuses when a bolt of `requires_bolts` is not integrated into the topic branch (its `integrated_commit` must be
contained in the topic branch; the missing bolts are named), when the bolt is already integrated or already started, and
when the bolt does not belong to the intent. It records `git.provider`, `git.branch`, `git.worktree` and `git.base_commit`
in `bolt.md` and a `branch-created` event in `construction-log.md`. For a `tdd-verified-construction-bolt`, `base_commit`
is the base of the verification loop.

During construction, each stage ends with a commit from the bolt worktree:

```sh
aidlc-git commit --intent rag-indexing-87d7fac1 --bolt indexer-core-chunking-87d7fac1 --stage plan --summary "Record the plan"
```

The paths of a bolt commit are the bolt directory `memory-bank/bolts/<bolt-id>`, the `owned_paths` of `bolt.md` and the unit
directory; the stage `complete` also includes `requirements.md` of the intent. The completion commit and the integration are
run by `.specsmd/aidlc/scripts/bolt-complete.cjs`:

```sh
node .specsmd/aidlc/scripts/bolt-complete.cjs indexer-core-chunking-87d7fac1
```

The script updates the statuses, runs `aidlc-git commit ... --stage complete` in the bolt worktree, then
`aidlc-git integrate --bolt` in the topic worktree recorded in `git.topic_worktree`, and prints
`aidlc-git commit exit <n>` and `aidlc-git integrate exit <n>`. A bolt without a `git:` block skips both calls. If a call
fails, the statuses are already updated; run the printed retry commands instead of the script.
The executable of both calls is `AIDLC_GIT_BIN` when set, otherwise `integrations/specsmd/bin/aidlc-git` of the root of the
work tree in which the call runs, otherwise `aidlc-git` on `PATH`.

For the verified loop (`tdd-verified-construction-bolt`) see [Verified construction loop](../verification/loop.md). The gate
notes of this intent are documented there and in [Verification configuration](../verification/configuration.md):
`aidlc-gate checkpoint --reject` (section 12 of the loop guide) and the configurable gate command timeout
`timeouts.command_ms` (section 3.7 of the configuration reference). Gate commands run from the repository root use the root
`vitest.config.ts`, which collects the tests of the package `integrations/specsmd` only, so fixtures and checks under
`memory-bank/` are not collected.

### 6.3 Operations

```sh
aidlc-git stage start --intent rag-indexing-87d7fac1 --stage operations
aidlc-git commit --intent rag-indexing-87d7fac1 --stage operations --summary "Record the build and deploy results"
aidlc-git integrate --intent rag-indexing-87d7fac1 --stage operations --summary "Integrate the operations artifacts"
```

`stage start` creates `<topic>--operations--<intent-id>` from the topic tip. It refuses when the stage branch is already recorded in
`requirements.md` or already exists. The version tag of a build comes from the release flow (section 6.7), not from a
commit hash.

### 6.4 Integration

`aidlc-git integrate (--stage inception|operations | --bolt <bolt-id>) --intent <intent-id>` runs in the topic worktree and
never in the worktree of the branch being merged. With `bolt_integration: local-merge` (default):

1. It checks that the work worktree and the topic worktree are clean and that the branch has changes against the topic.
2. It merges the work branch with `git merge --no-ff` and a message built from the diff: the subject is
   `merge(<intent-id>): integrate bolt <bolt-id>` or `merge(<intent-id>): integrate stage <stage>`, the body lists the
   changed paths grouped by module.
3. It checks `git merge-base --is-ancestor <branch> <topic>`, writes `integrated_commit` (`<stage>_integrated_commit` for a
   stage) to the state file and the event to the log, and commits both in a record commit
   `docs(<unit>): record integration of bolt <bolt-id>`.
4. It removes the worktree through its provider and deletes the merged branch, only after the ancestor check.

Worktree removal and branch deletion never happen before the ancestor check succeeds. If recording fails, the topic
worktree is reset to the pre-merge commit (only while `HEAD` is a commit of this run), and the branch and worktree are kept.
If only the removal fails after the commits, the command reports what remains; running it again finishes the removal.

With `bolt_integration: pr`, `integrate` merges nothing: it prints the title and the body of an MR/PR to the topic branch
(`--breaking` and `--verification` fill the sections of the body); the MR/PR is opened by the developer.

### 6.5 Conflicts after integrate

On a merge conflict `integrate` runs `git merge --abort`, so the topic worktree is clean and on the pre-merge commit, prints
the conflicting files and exits with code `6`. Nothing is resolved automatically and the work branch and worktree are kept.
To resolve:

1. In the work worktree, merge the topic branch into the work branch with a message that passes the commit rules:
   `git merge -m "merge(<intent-id>): merge <topic> into <work branch>" <topic>`.
2. Resolve the files named in the output, commit the resolution with a message that passes the commit rules, and re-run
   the verification of the bolt when its code changed.
3. Run `aidlc-git integrate` again from the topic worktree.

If the topic worktree reports uncommitted changes (exit code `3`), commit or discard them first; a dirty work worktree
blocks the integration for the same reason.

### 6.6 Intent finish

```sh
aidlc-git intent finish rag-indexing-87d7fac1 --summary "Add the retrieval indexer" --verification "npm run check"
```

`intent finish` runs in the topic worktree on the topic branch. After `git fetch --prune` (skipped with `--no-fetch`) it
refuses, with exit code `3` and the evidence of every failed condition, unless:

- every bolt and unit of the intent is `complete` and every bolt with a `git:` block has an `integrated_commit` that the
  topic branch contains, and the recorded inception and operations stages are integrated;
- no work branch of the intent (local or on the remote) is unmerged into the topic branch;
- the documentation is bilingual: each changed path under `docs/en/` has the same path under `docs/ru/` and conversely, and
  `README.md` changes together with `README.ru.md`;
- the diff against `<remote>/<base>` adds no line that matches `commit.forbidden_patterns` outside `.claude/`, `.specsmd/`,
  `memory-bank/`, `CLAUDE.md` and `CLAUDE.local.md`.

On success it writes `memory-bank/intents/<intent-id>/merge-request.md` (title
`merge(<intent-id>): merge <topic> into <base>` and the sections Summary, Changes per module, Breaking changes,
Verification). `aidlc-git pr prepare --intent <intent-id>` writes the same file without the completion checks, for a topic
branch that is published before the intent is complete.

### 6.7 Publish, release and hotfix

Push and MR/PR creation are never automatic. `publish` without `--confirm` prints the exact commands and has no side effects:

```sh
aidlc-git publish --intent rag-indexing-87d7fac1
aidlc-git publish --intent rag-indexing-87d7fac1 --confirm
```

With `--confirm` it runs, in order, `git push <remote> refs/heads/<source>:refs/heads/<source>`, for release and hotfix
`git push <remote> refs/tags/v<version>`, and one `pr_tool` call per prepared MR/PR file (`gh pr create` shape; `glab mr
create` for `glab`). The MR/PR files must exist first: `pr prepare` or `intent finish` for a topic branch, `release finish`
or `hotfix finish` for a release or a hotfix; `publish` names the command to run when a file is missing. The first failing step stops the run and names the finished and the remaining commands. `publish` is
human-only: the Bash guard denies it, raw `git push` and `gh pr create` for roles of the verified loop and asks the developer
to run the command with the `!` prefix (see [Guard rules and repository hooks](hooks.md)).

Release and hotfix flows use SemVer `MAJOR.MINOR.PATCH` without leading zeros and tags `v<version>`; the version is passed
explicitly and `package.json` versions are not changed.

```sh
aidlc-git release start --version 1.2.0
# work and commit in the printed worktree of release/1.2.0
aidlc-git release finish --version 1.2.0 --summary "Release 1.2.0"
aidlc-git publish --release 1.2.0 --confirm

aidlc-git hotfix start --name memory-ttl
aidlc-git hotfix finish --version 1.2.1 --name memory-ttl --summary "Fix the memory TTL"
aidlc-git publish --hotfix memory-ttl --confirm
```

- `release start` creates `release/<version>` from `<remote>/<base_branch>` with its worktree; `hotfix start` creates
  `hotfix/<name>` from `<remote>/main`. Both refuse an existing branch or tag and fail with exit code `5` when the fetch
  fails.
- `release finish` and `hotfix finish` create the annotated local tag `v<version>` and write two MR/PR files, to `main` and
  to the base branch (`memory-bank/releases/<version>/to-<target>.md` and `memory-bank/hotfixes/<name>/to-<target>.md`). They
  refuse a dirty worktree, an existing tag and a missing target. Without `--version` / `--name`, `release finish` takes the
  version from the current branch name.
- `release/*` and `hotfix/*` reach `main` and `dev` only through the two MR/PRs. `publish` pushes the tag only when it is an
  ancestor of the tip of the source branch. Tags are created locally and published only by `publish --confirm`.

## 7. Commit and MR/PR text

Messages are built from the diff, not from free text: the body lists every changed path of the staged diff (for merges, of
the merged branch) with its change kind, grouped by module; the summary paragraph is supplied by the caller after reading
that diff. The templates are:

| Message | Subject |
|---------|---------|
| Stage commit of a bolt | `docs(<unit>): record stage <stage> of bolt <bolt-id>` |
| Completion commit | `docs(<unit>): complete bolt <bolt-id>` |
| Stage commit of inception or operations | `docs(<intent-id>): record stage <stage>` |
| Integration merge | `merge(<intent-id>): integrate bolt <bolt-id>` or `merge(<intent-id>): integrate stage <stage>` |
| Integration record | `docs(<unit>): record integration of bolt <bolt-id>` or `docs(<intent-id>): record integration of stage <stage>` |
| MR/PR | title `merge(<scope>): merge <source> into <target>`; sections Summary, Changes per module, Breaking changes, Verification |

Every generated text is checked against the `commit:` rules of `memory-bank/git.yaml` (types, scope, body, forbidden
patterns) before it is used, and a refused text stops the command. The tool-generated record subject
`docs(<unit>): ...` is exempt from the type list; the other rules apply. Changing the rules changes the validator, the Bash
guard and the `commit-msg` hook without code changes (see [Configuration](configuration.md)). There is no length limit on
commit or MR/PR text.

## 8. Related documents

- [Command reference](cli.md): every command, option and exit code.
- [Configuration](configuration.md): `memory-bank/git.yaml`.
- [Guard rules and repository hooks](hooks.md): protected branches, refused commits and pushes, hook installation.
- [AI-DLC methodology](../aidlc/methodology.md): phases, bolts, bolt types, identifiers.
- [Verified construction loop](../verification/loop.md) and [Verification configuration](../verification/configuration.md).
