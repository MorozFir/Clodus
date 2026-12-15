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
dev                       integration, default target branch (target_branch)
 └─ feature/rag-indexer                          topic branch, one intent, checked out in the topic worktree
     ├─ (session bolts)                          commits are made directly on the topic branch
     ├─ bolt/indexer-core-chunking-87d7fac1      isolated bolt, merged back with one --no-ff merge commit
     └─ bolt/indexer-core-ranking-87d7fac1       isolated bolt, merged back with one --no-ff merge commit
```

```mermaid
flowchart LR
  I[inception and operations commits] --> T[topic branch]
  S[session bolt commits] --> T
  B[bolt/bolt-id, one merge commit] --> T
  D[target branch] -->|aidlc-git sync| T
  T -->|MR/PR| D
```

| Rule | Value |
|------|-------|
| Long-lived branches | `main` (releases), `dev` (integration); no commits, merges, rebases, resets or pushes on them |
| Topic branch | `<type>/<name>`, `<type>` is `feature`, `fix` or `hotfix`; it is the branch checked out in the terminal of the developer (or created from a protected branch by `aidlc-git intent start`); one topic branch holds one intent |
| Target branch | The branch the topic branch is delivered to: `target_branch` of `memory-bank/git.yaml` (default `dev`), `main` for a `hotfix` topic, or the value of `--target`; recorded per intent |
| Inception and operations | Commits on the topic branch; there are no branches per stage |
| Bolt | A session bolt works on the topic branch; an isolated bolt works on `bolt/<bolt-id>` in its own worktree (`--isolated`, or every bolt with `bolt_branches: always`) |
| Bolt branch into topic branch | One `git merge --no-ff` by `aidlc-git integrate`, carrying the trailers `Bolt: <bolt-id>` and `Intent: <intent-id>`; no record commit follows it |
| Target branch into topic branch | `aidlc-git sync`, only while no bolt of the intent is in a verify loop |
| Topic branch into the target branch, `release/*` and `hotfix/*` into `main` and `dev` | Always an MR/PR |
| Push, MR/PR and merge | The developer, or the main session of an intent at level `autonomous` through `aidlc-git publish --confirm` and `aidlc-git pr merge --confirm` for an allowed target (not a protected branch other than `target_branch`; `main` stays with the developer); release and hotfix stay with the developer |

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

`id check` looks for the id in `memory-bank/` of the current tree, in `<remote>/<target>` (`git ls-tree`), in the trees of
local and remote branches, in branch names and in the branch names of worktrees, after `git fetch --prune`. It exits `0`
when the id is free, `4` when it is taken (every location is printed) and `5` when the check is incomplete (for example the
fetch failed; the remaining sources are still checked and a warning is logged).

### 3.2 Branch names

One function builds branch names from ids and one pattern validates them; the Bash guard and the repository hooks use the
same pattern.

| Branch | Name |
|--------|------|
| Topic | `<type>/<name>`, `<name>` is chosen by the developer in kebab-case, for example `feature/rag-indexer` |
| Bolt | `bolt/<bolt-id>`, the whole bolt id including the intent hash, for example `bolt/indexer-core-chunking-87d7fac1`; exists only for an isolated bolt |
| Release | `release/<major>.<minor>.<patch>` |
| Hotfix | `hotfix/<name>` |

A topic branch name never contains `--` as a stage separator and there are no branches per stage. A bolt branch cannot be a
topic branch and cannot be a target branch. A generated name longer than `name_max_length` (default `120`) is refused with
the id to shorten; names are never truncated. Bolt branches are derived from the bolt id and are never parsed back into ids;
the mapping from an id to a branch and a worktree is stored in the artifacts (section 5).

Example: bolt `git-cli-naming-87d7fac1` of intent `git-workflow-87d7fac1`, started with `--isolated`, is developed in
`bolt/git-cli-naming-87d7fac1`; started without it, it is developed on `feature/git-workflow`.

## 4. Worktree providers

Every isolated bolt branch lives in its own worktree. The provider is chosen per command run from `worktree_provider` in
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
Both blocks carry `schema: aidlc-git-state/v2`.

| File | Key `git:` | Content |
|------|------------|---------|
| `memory-bank/intents/<intent-id>/requirements.md` | `schema`, `topic_branch`, `target_branch`, `topic_worktree` | Topic branch of the intent, the branch it is delivered to and the worktree in which `intent start` ran |
| `memory-bank/bolts/<bolt-id>/bolt.md` | `schema`, `provider`, `branch`, `worktree`, `base_commit` | Branch and worktree of the bolt and the topic tip at its start; for a session bolt `branch` is the topic branch, `worktree` is the topic worktree and `provider` is `null` |
| `units/<unit>/construction-log.md` | table `Timestamp, Event, Branch, Worktree, Commit` | Event `branch-created`, written for an isolated bolt only |

Writes are atomic and keep all other keys of the frontmatter unchanged. The integration of a bolt is not recorded: it is
derived from the history of the topic branch, where the integration merge carries the trailer `Bolt: <bolt-id>` (a session
bolt is integrated by its completion commit, which carries the same trailer). Whether a branch is integrated is decided by
ancestry (`git merge-base --is-ancestor`), never by a stored commit id. Artifacts without a `git:` block are legacy: they
are reported as such by `aidlc-git status` and are not backfilled. A block of another schema is refused (section 8).
`aidlc-gate init` uses `git.base_commit` of `bolt.md` as the base of the verification loop and refuses when `HEAD` does not
descend from it or when the checked-out branch differs from `git.branch`; a bolt without a `git:` block keeps the previous
behavior (see [Verified construction loop](../verification/loop.md)).

`aidlc-git status [--intent <intent-id>]` lists the topic branch and the bolts with their provider, branch, worktree and
state: `integrated`, `unmerged`, `missing` (a recorded branch or worktree is absent), `legacy` or `unknown`.

## 6. Lifecycle of an intent

All commands run from the directory shown in the "Where" column. The terminal of the developer stays on the topic branch; only
an isolated bolt works in another worktree.

| Step | Command | Where | Result |
|------|---------|-------|--------|
| 1. Intent start | `aidlc-git intent start` | topic branch, or a protected branch with `--type` and `--name` | `git:` block of `requirements.md` with the topic branch, target branch and topic worktree |
| 2. Inception commits | `aidlc-git commit --stage inception` | topic worktree | commit of the intent directory on the topic branch |
| 3. Bolt start | `aidlc-git bolt start [--isolated]` | topic worktree | session bolt on the topic branch, or `bolt/<bolt-id>` and its worktree |
| 4. Bolt commits and completion | `aidlc-git commit`, `bolt-complete.cjs` | worktree of the bolt | stage and completion commits |
| 5. Bolt integration | `aidlc-git integrate --bolt` | topic worktree | isolated bolt: one `--no-ff` merge commit, bolt branch and worktree removed; session bolt: nothing to merge |
| 6. Sync | `aidlc-git sync` | topic worktree | target branch merged into the topic branch |
| 7. Operations | `aidlc-git commit --stage operations` | topic worktree | commit on the topic branch |
| 8. Intent finish | `aidlc-git intent finish` | topic worktree | completion checks, MR/PR file of the topic branch |
| 9. Publish | `aidlc-git publish --intent --confirm` | topic worktree, by the developer or the main session at level `autonomous` | push of the topic branch and the MR/PR to the target branch |
| 10. Merge | `aidlc-git pr merge --intent --confirm` | topic worktree, by the developer or the main session at level `autonomous` | merge commit of the MR/PR on the target branch after the local suite result and the CI gate |

### 6.1 Intent start (inception)

```sh
aidlc-git id new --kind intent --slug rag-indexing
aidlc-git id check --kind intent --id rag-indexing-87d7fac1
aidlc-git intent start --intent rag-indexing-87d7fac1
```

`intent start` on a topic branch (`feature/<name>`, `fix/<name>` or `hotfix/<name>`) adopts the current branch as the topic
branch: nothing is created and the current worktree becomes the topic worktree. On a protected branch the topic branch is
created in the current worktree with `git switch -c`, so the terminal is on it afterwards:

```sh
aidlc-git intent start --intent rag-indexing-87d7fac1 --type feature --name rag-indexer
```

On a protected branch `--type` and `--name` are required (exit `2` otherwise); on a topic branch they are refused. A `hotfix`
topic is created only from `main`. The command records `topic_branch`, `target_branch` and `topic_worktree` in the `git:`
block of `requirements.md` and does not commit; the block is committed with the first inception commit. A repeated run on
the same topic branch reports `already_started` and changes nothing; a run on another branch than the recorded one is
refused.

The target branch is `--target`, otherwise `main` for a `hotfix` topic, otherwise `target_branch` of `memory-bank/git.yaml`
(default `dev`). The command refuses (exit `3`) when the target equals the topic branch, when it is a bolt branch, or when it
exists neither locally nor as `<remote>/<target>`. A bolt branch, a branch of the earlier form with a stage in the name and a release branch
cannot be adopted as the topic branch.

The inception skills (intent-create, requirements, units, story-create, bolt-plan, review) call `id new`, `id check` and
`commit` at their steps. Inception and operations commits are made on the topic branch:

```sh
aidlc-git commit --intent rag-indexing-87d7fac1 --stage inception --summary "Add requirements and units of the indexer"
```

`commit` stages only the paths of the stage (the intent directory) and commits them on the checked-out branch, which must be
the recorded topic branch, with a message built from the staged diff (section 7). It refuses on protected branches, on a
branch that is not the recorded branch, and when there is nothing to commit; changes outside the stage paths are left
uncommitted and reported as a warning. There is nothing to integrate after inception.

### 6.2 Construction

```sh
aidlc-git bolt start indexer-core-chunking-87d7fac1
aidlc-git bolt start indexer-core-ranking-87d7fac1 --isolated
```

`bolt start` reads the planned `bolt.md` at the tip of the topic branch. The branch form depends on `bolt_branches`
(see [Configuration](configuration.md), section 3.1):

| Mode | When | Result |
|------|------|--------|
| Session bolt | `bolt_branches: when-isolated` (default) and no `--isolated` | No branch is created; the bolt works on the topic branch in the topic worktree. `git.branch` is the topic branch, `git.worktree` the topic worktree, `git.provider` is `null` |
| Isolated bolt | `--isolated`, or `bolt_branches: always` | Branch `bolt/<bolt-id>` and its worktree from the topic tip through the worktree provider; a `branch-created` event in `construction-log.md` |

Use an isolated bolt when several bolts run in parallel: a session bolt shares the working tree of the topic branch, so at
most one session bolt of an intent is active at a time. `bolt start` refuses (exit `3`) when:

- `bolt.md` is missing at the tip of the topic branch or the bolt belongs to another intent;
- the bolt is already integrated into the topic branch or already started (branch `bolt/<bolt-id>` exists or is recorded);
- a bolt of `requires_bolts` is not integrated into the topic branch (the missing bolts are named);
- a session bolt is requested outside the topic worktree on the topic branch, or another session bolt of the intent is not
  complete (the message names it and suggests `--isolated`).

It records the `git:` block in `bolt.md` (section 5). For a `tdd-verified-construction-bolt`, `base_commit` is the base of
the verification loop.

During construction, each stage ends with a commit from the worktree of the bolt:

```sh
aidlc-git commit --intent rag-indexing-87d7fac1 --bolt indexer-core-chunking-87d7fac1 --stage plan --summary "Record the plan"
```

The paths of a bolt commit are the bolt directory `memory-bank/bolts/<bolt-id>`, the `owned_paths` of `bolt.md` and the unit
directory; the stage `complete` also includes `requirements.md` of the intent. The checked-out branch must be the branch
recorded in `git.branch` of the bolt. The message of the `complete` commit ends with the trailers `Bolt: <bolt-id>` and
`Intent: <intent-id>`. The completion commit is made by `.specsmd/aidlc/scripts/bolt-complete.cjs`, run by the worker of
the bolt in its own worktree; the integration is a separate step of the coordinator (`aidlc-run finish`, see
[Parallel bolt execution](../execution/guide.md), section 4.1):

```sh
node .specsmd/aidlc/scripts/bolt-complete.cjs indexer-core-chunking-87d7fac1
```

The script updates the statuses and runs `aidlc-git commit ... --stage complete` in the worktree of the bolt; it prints
`aidlc-git commit exit <n>` and exits `1` when the call failed. It does not integrate the bolt branch. A bolt without a
`git:` block skips the call. If the call fails, the statuses are already updated; run the printed retry command instead
of the script. The executable is `AIDLC_GIT_BIN` when set, otherwise `integrations/specsmd/bin/aidlc-git` of the root
of the work tree in which the call runs, otherwise `aidlc-git` on `PATH`; an `AIDLC_GIT_BIN` that names a launcher
`<root>/integrations/specsmd/bin/aidlc-git` runs the `dist/bin/aidlc-git.js` beside that launcher directly, because the
launcher would select its dist from the git top level of the working directory (the bolt worktree). The coordinator
never runs this script, a launcher or a dist file from a bolt worktree: `aidlc-run finish` requires the completion
commit to exist on the bolt branch and runs `aidlc-git integrate --bolt` from the topic worktree with its own program.

For the verified loop (`tdd-verified-construction-bolt`) see [Verified construction loop](../verification/loop.md). The gate
notes of this intent are documented there and in [Verification configuration](../verification/configuration.md):
`aidlc-gate checkpoint --reject` (section 12 of the loop guide) and the configurable gate command timeout
`timeouts.command_ms` (section 3.7 of the configuration reference). Gate commands run from the repository root use the root
`vitest.config.ts`, which collects the tests of the package `integrations/specsmd` only, so fixtures and checks under
`memory-bank/` are not collected.

### 6.3 Operations

```sh
aidlc-git commit --intent rag-indexing-87d7fac1 --stage operations --summary "Record the build and deploy results"
```

Operations artifacts are committed on the topic branch like the inception artifacts; there is no branch per stage and no
integration step. The version tag of a build comes from the release flow (section 6.8), not from a commit hash.

### 6.4 Integration

`aidlc-git integrate --intent <intent-id> --bolt <bolt-id>` runs in the topic worktree and never in the worktree of the branch
being merged. The behavior depends on the kind of the bolt:

- A session bolt has no branch to merge. The command succeeds with `mode: session` when the bolt is complete: its work is
  already on the topic branch and the completion commit with the trailer `Bolt: <bolt-id>` is the integration. It refuses
  while the bolt is not complete, and `--continue` is a usage error for it.
- An isolated bolt is merged with `bolt_integration: local-merge` (default) as follows.

1. It checks that neither the bolt nor any session bolt of the intent is in a verify loop (a loop phase other than
   `complete` or `aborted`), that the
   worktree of the bolt and the topic worktree are clean and that the branch has changes against the topic branch.
2. It merges `bolt/<bolt-id>` with `git merge --no-ff` and a message built from the diff: the subject is
   `merge(<intent-id>): integrate bolt <bolt-id>`, the body lists the changed paths grouped by module, and the message ends
   with the trailers `Bolt: <bolt-id>` and `Intent: <intent-id>`. This is the single commit of the integration: no record
   commit follows and no state file is changed.
3. It checks `git merge-base --is-ancestor bolt/<bolt-id> <topic>`, removes the worktree through its provider and deletes the
   merged branch, only after the ancestor check.

If the merge commit exists but the ancestor check fails, the topic worktree is reset to the pre-merge commit (only while
`HEAD` is the merge of this run) and the branch is kept. If only the removal fails, the command reports what remains;
running it again finishes the removal. A run after a completed integration exits `0` with "already integrated" and changes
nothing. The integration state is read from git: `aidlc-git status` and `intent finish` call a bolt integrated when a commit
with the trailer `Bolt: <bolt-id>` is reachable from the topic branch.

With `bolt_integration: pr`, `integrate` merges nothing: it prints the title and the body of an MR/PR to the topic branch
(`--breaking` and `--verification` fill the sections of the body); the MR/PR is opened by the developer, or by the main
session of an intent at level `autonomous` through `aidlc-git publish`.

### 6.5 Sync with the target branch

```sh
aidlc-git sync --intent rag-indexing-87d7fac1
```

`sync` runs in the topic worktree on the topic branch. It fetches (`--no-fetch` uses the existing `<remote>/<target>` or the
local target branch), and merges the target branch of the intent into the topic branch with one `--no-ff` merge commit
`merge(<intent-id>): merge <target> into <topic>`. It prints `up to date` and changes nothing when the target is already
contained in the topic branch.

Sync policy:

- `sync` merges only while no bolt of the intent is in a verify loop. A loop needs a stable `base_commit` and test lock, so
  while any loop is in a phase other than `complete` or `aborted`, `sync` is refused (exit `3`) with the reason, naming the
  bolts and phases, and merges nothing. Run it after the loops are complete or aborted.
- Bolt branches never receive a merge of the topic branch or of the target branch. A bolt branch is created from the topic
  tip and is only merged back; the target reaches an isolated bolt only through the topic branch after the bolt is integrated.
- A conflict of `sync` aborts the merge (the topic worktree is clean and on the previous commit), prints the conflicting
  files and exits `6`. Resolve it with a manual `git merge` of the target branch on the topic branch; this is allowed
  because no verify loop is active.
- A bolt started before this policy, whose lock must follow a base branch merged into its branch, uses the re-lock procedure
  of [Verified construction loop](../verification/loop.md), section 7.4.

### 6.6 Conflicts after integrate

On a merge conflict of an isolated bolt `integrate` runs `git merge --abort`, so the topic worktree is clean and on the
pre-merge commit, prints the conflicting files and the steps below, and exits with code `6`. Nothing is resolved
automatically and the bolt branch and worktree are kept. Conflicts are resolved on the topic branch, after the bolt is
complete (never inside the bolt branch and never while a verify loop is active):

1. In the topic worktree run `git merge --no-ff --no-commit bolt/<bolt-id>`.
2. Resolve the files named in the output and stage them with `git add`.
3. Run `aidlc-git integrate --intent <intent-id> --bolt <bolt-id> --continue`.

`--continue` checks that the merge in progress merges exactly the tip of the bolt branch, that no path is unmerged, that the
index holds nothing but the resolution, and that the worktree of the bolt is clean. It then commits the merge with the same
message and trailers as a clean integration and removes the branch and the worktree. It is refused with
`bolt_integration: pr`, while a verify loop of the intent is active, and when no merge is in progress. A merge committed by
hand without the trailers is not recognized as the integration; the refusal text describes how to redo it.

If the topic worktree reports uncommitted changes (exit code `3`), commit or discard them first; a dirty worktree of the bolt
blocks the integration for the same reason.

### 6.7 Intent finish

```sh
aidlc-git intent finish rag-indexing-87d7fac1 --summary "Add the retrieval indexer" --verification "npm run check"
```

`intent finish` runs in the topic worktree on the topic branch. After `git fetch --prune` (skipped with `--no-fetch`) it
refuses, with exit code `3` and the evidence of every failed condition, unless:

- every bolt and unit of the intent is `complete` and every bolt with a `git:` block is integrated, that is a commit with the
  trailer `Bolt: <bolt-id>` is reachable from the topic branch;
- no bolt branch of the intent (local or on the remote) is unmerged into the topic branch;
- the documentation is bilingual: each changed path under `docs/en/` has the same path under `docs/ru/` and conversely, and
  `README.md` changes together with `README.ru.md`;
- the diff against `<remote>/<target>` adds no line that matches `commit.forbidden_patterns` outside `.claude/`,
  `.specsmd/`, `memory-bank/`, `CLAUDE.md` and `CLAUDE.local.md`.

On success it writes `memory-bank/intents/<intent-id>/merge-request.md` (title
`merge(<intent-id>): merge <topic> into <target>` and the sections Summary, Changes per module, Breaking changes,
Verification). `aidlc-git pr prepare --intent <intent-id>` writes the same file without the completion checks, for a topic
branch that is published before the intent is complete.

### 6.8 Delivery, release and hotfix

Delivery of an intent is push of the topic branch, creation of the MR/PR and merge of the MR/PR into the target branch.
The developer runs it, or the main session of an intent at level `autonomous` runs it without a `!` command through
`aidlc-git publish --intent <intent-id> --confirm` and then `aidlc-git pr merge --intent <intent-id> --confirm`. The
autonomous path is limited to the two commands from the main session, to an intent target that is not a protected branch
other than `target_branch` of `memory-bank/git.yaml` (with this project `main` is refused and `dev` and non-protected
branches are allowed), and to a worker-free run: `aidlc-git` itself refuses `publish --confirm` and `pr merge --confirm`
under a worker role. Release, hotfix, raw `git push`, `gh pr create`, `gh pr merge`, `glab mr create` and `glab mr merge`
stay with the developer at every level; see [Guard rules and repository hooks](hooks.md).

At the end of an intent the construction agent runs the two delivery commands after `aidlc-git intent finish` when the
intent level is `autonomous`; below `autonomous` it prints both commands for the developer and runs neither. On any
failure the agent stops, passes the failure report to the developer and ends the intent flow; it does not retry with
other flags, force-push, rebase, close or edit the MR/PR, and the MR/PR stays open (see
[Parallel bolt execution](../execution/guide.md), section 4.4).

`publish` without `--confirm` prints the exact commands and has no side effects:

```sh
aidlc-git publish --intent rag-indexing-87d7fac1
aidlc-git publish --intent rag-indexing-87d7fac1 --confirm
```

With `--confirm` it runs, in order, `git push <remote> refs/heads/<source>:refs/heads/<source>`, for release and hotfix
`git push <remote> refs/tags/v<version>`, and one `pr_tool` call per prepared MR/PR file (`gh pr create` shape; `glab mr
create` for `glab`). The MR/PR files must exist first: `pr prepare` or `intent finish` for a topic branch, `release finish`
or `hotfix finish` for a release or a hotfix; `publish` names the command to run when a file is missing. Re-running
`publish --intent --confirm` when the topic branch is already pushed at the same commit and an open MR/PR from the topic
branch to the target branch exists skips those steps and creates no second MR/PR; a remote topic branch that differs from
the local tip by a non-fast-forward fails without force. The first failing step stops the run and prints the failure
report: the finished steps, the failed step with the git or `pr_tool` error, the MR/PR URL when it exists and the
remaining commands. Below `autonomous` the Bash guard denies `publish --confirm` and asks the developer to run it with the
`!` prefix; at `autonomous` the two intent commands are allowed from the main session only (see
[Guard rules and repository hooks](hooks.md)).

`aidlc-git pr merge --intent rag-indexing-87d7fac1` without `--confirm` prints the preconditions with their state and the
exact `pr_tool` merge command and makes no remote write; it exits `0` when all preconditions hold and non-zero otherwise.
With `--confirm` it checks the preconditions in order and stops at the first failure:

1. exactly one open MR/PR from the topic branch to the target branch of the intent exists;
2. the head commit of the MR/PR equals the local topic tip and the remote topic branch tip (`<sha>`);
3. a passing local suite result exists for `<sha>` (`<git-common-dir>/aidlc/suite-results/<sha>.json`); when it is missing
   the command refuses and names `aidlc-git intent finish` and the suite command, and it never runs the suite itself;
4. the MR/PR is mergeable without conflicts with the target branch;
5. the CI gate holds (`merge_request.require_ci` and `merge_request.ci_wait_ms` of `memory-bank/git.yaml`, section 3.4 of
   [Configuration](configuration.md)): a failed, cancelled or timed-out check stops the merge; pending checks are polled at
   intervals of at least 10 s until they finish or `ci_wait_ms` elapses; with no checks, `require_ci: true` stops and names
   the key while `require_ci: false` leaves the local suite result as the gate; `success`, `skipped` and `neutral` pass.

When all checks hold, `pr merge --confirm` runs `gh pr merge <number> --merge --match-head-commit <sha>` (the `glab mr merge`
form for `pr_tool: glab`) and prints the MR/PR URL and the merge commit. The flags `--admin`, `--auto`, `--squash`,
`--rebase` and `--delete-branch` are never passed, so remote branch protection is not bypassed. A failure stops and prints
the same failure report as `publish`; the agent does not retry with other flags, force-push, rebase, close or edit the
MR/PR. See [Command reference](cli.md), section 3.12.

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

- `release start` creates `release/<version>` from `<remote>/<target_branch>` with its worktree; `hotfix start` creates
  `hotfix/<name>` from `<remote>/main`. Both refuse an existing branch or tag and fail with exit code `5` when the fetch
  fails.
- `release finish` and `hotfix finish` create the annotated local tag `v<version>` and write two MR/PR files, to `main` and
  to the target branch (`memory-bank/releases/<version>/to-<target>.md` and `memory-bank/hotfixes/<name>/to-<target>.md`). They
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
| Completion commit | `docs(<unit>): complete bolt <bolt-id>`, trailers `Bolt: <bolt-id>`, `Intent: <intent-id>` |
| Stage commit of inception or operations | `docs(<intent-id>): record stage <stage>` |
| Integration merge | `merge(<intent-id>): integrate bolt <bolt-id>`, trailers `Bolt: <bolt-id>`, `Intent: <intent-id>` |
| Sync merge | `merge(<intent-id>): merge <target> into <topic>` |
| MR/PR | title `merge(<scope>): merge <source> into <target>`; sections Summary, Changes per module, Breaking changes, Verification |

Every generated text is checked against the `commit:` rules of `memory-bank/git.yaml` (types, scope, body, forbidden
patterns) before it is used, and a refused text stops the command. The tool-generated subject `docs(<unit>): ...` is exempt
from the type list; the other rules apply. Changing the rules changes the validator, the Bash guard and the `commit-msg`
hook without code changes (see [Configuration](configuration.md)). There is no length limit on commit or MR/PR text.

## 8. Conversion of old git blocks

The `git:` blocks of the earlier lifecycle (a topic branch with a branch and a worktree per stage and per bolt, and a
stored commit id per integration) were converted once, by a one-off conversion done for this repository. There is no
conversion command. Every command that reads a `git:` block of another schema refuses (exit `3`) with the message
`convert its git block to schema aidlc-git-state/v2`, naming the file; nothing is changed.

The conversion rules, when a block has to be converted by hand:

- `requirements.md` keeps `topic_branch` and `topic_worktree`, gets `target_branch` (the former `base_branch` value) and
  `schema: aidlc-git-state/v2`; the keys of the branches and worktrees per stage and of recorded integration commits are removed.
- `bolt.md` keeps `provider`, `branch`, `worktree` and `base_commit`, gets `schema: aidlc-git-state/v2`; the key of the
  recorded integration commit is removed.
- The integration of a historical bolt is read from its merge commit `merge(<intent-id>): integrate bolt <bolt-id>` in the
  history of the topic branch, so no integration key is needed; the commits of the earlier lifecycle stay valid.
- Intents and bolts without a `git:` block stay legacy: `aidlc-git status` reports them as `legacy`.
- Branch names of the form `<topic>--<stage>--...` of earlier intents are still classified as valid branch names by the
  guard and the hooks, and no command creates them.
- Check the result with `aidlc-git status --intent <intent-id>`; undo a conversion by reverting the commit that made it.

## 9. Related documents

- [Command reference](cli.md): every command, option and exit code.
- [Configuration](configuration.md): `memory-bank/git.yaml`.
- [Guard rules and repository hooks](hooks.md): protected branches, refused commits and pushes, hook installation.
- [AI-DLC methodology](../aidlc/methodology.md): phases, bolts, bolt types, identifiers.
- [Verified construction loop](../verification/loop.md) and [Verification configuration](../verification/configuration.md).
- [Parallel bolt execution](../execution/guide.md): backends, coordinator loop, integration of finished bolts with `aidlc-run finish`, cleanup.
