# Command reference

[Русский](../../ru/git/cli.md)

## 1. Purpose

This reference lists every `aidlc-git` command with its options, refusals, results and exit codes. The lifecycle in which
the commands are used is described in [Git workflow](workflow.md), the keys of `memory-bank/git.yaml` in
[Configuration](configuration.md), the guard rules and the repository hooks in [Guard rules and repository hooks](hooks.md).

## 2. Invocation

`integrations/specsmd/bin/aidlc-git` is a POSIX `sh` launcher that finds the repository root from the working directory and
runs `integrations/specsmd/dist/bin/aidlc-git.js`. The built package is required: when `dist/` is missing the launcher
prints `aidlc-git: run "npm ci" at the repository root` and exits `1`.

```text
aidlc-git <command> [<subcommand>] [options]
```

The examples of the guides write `aidlc-git` for `integrations/specsmd/bin/aidlc-git`.

### 2.1 Global options

| Option | Effect |
|--------|--------|
| `--json` | Prints one JSON object on stdout instead of the text result |
| `--log-level <level>` | Log level on stderr: `debug`, `info`, `warn`, `error`; the level comes from this option, then `AIDLC_LOG_LEVEL`, then `warn` |
| `-h`, `--help` | Prints the help of the command or subcommand |

Results go to stdout and logs to stderr. The JSON object has the fields `schema` (`aidlc-git-result/v1`), `command`, `ok`,
`exit_code` and the data of the command under `result`; a refusal puts its reasons under `problems`; an error puts
`error.code` and `error.message`.

### 2.2 Exit codes

| Code | Name | Meaning |
|------|------|---------|
| `0` | `OK` | Success |
| `1` | `ERROR` | Unexpected error, a failed step of `publish --confirm` or `pr merge --confirm`, a failed write of release or hotfix files, a failed `integrate` removal; the message names the step and what remains |
| `2` | `USAGE` | Invalid or missing arguments, an invalid slug or id, an unknown option value |
| `3` | `REFUSED` | The request is valid but the repository state or a rule forbids it; nothing is changed beyond what the message states |
| `4` | `TAKEN` | `id check`: the id exists |
| `5` | `INCOMPLETE` | A prerequisite failed, for example `git fetch --prune` (`id check`: the remaining sources were still checked; `sync`: nothing merged) |
| `6` | `CONFLICT` | `integrate`, `sync`: the merge conflicts; the merge was aborted |
| `7` | `CONFIG` | `memory-bank/git.yaml` is invalid; the message lists the JSON path of every error |

After any refused or failed command the repository is clean and on the commit it had before the command, with the reason
in the output.

## 3. Commands

| Command | Purpose |
|---------|---------|
| `id new`, `id check` | Generate and check ids |
| `intent start` | Topic branch of the intent: adopt the current branch or create it from a protected branch |
| `bolt start` | Session bolt on the topic branch, or `bolt/<bolt-id>` and its worktree with `--isolated` |
| `commit` | Commit the artifacts of a stage |
| `integrate` | Merge a bolt branch into the topic branch with one `--no-ff` merge commit |
| `sync` | Merge the target branch into the topic branch while no verify loop of the intent is active |
| `status` | Branches, worktrees and merge state of intents |
| `intent finish` | Completion checks of an intent and the MR/PR file of the topic branch |
| `pr prepare` | The MR/PR file of the topic branch without completion checks |
| `pr merge` | Merge the MR/PR of the topic branch into the target branch after the preconditions and the CI gate (dry run without `--confirm`) |
| `publish` | Push and open the MR/PR (dry run without `--confirm`) |
| `release start`, `release finish` | Release flow |
| `hotfix start`, `hotfix finish` | Hotfix flow |
| `config init` | Write `memory-bank/git.yaml` |
| `hooks install`, `hooks uninstall`, `hooks status` | Repository git hooks (see [hooks.md](hooks.md)) |

Commands that read the configuration refuse with exit code `7` when `memory-bank/git.yaml` is invalid. Every command refuses
with exit code `3` outside a git repository. Options of commands marked "required" are validated first (exit code `2`). A command that reads a `git:` block of another
schema than `aidlc-git-state/v2` refuses with exit code `3` (see [Git workflow](workflow.md), section 8).

### 3.1 id new

```text
aidlc-git id new --kind intent|unit|bolt|story --slug <slug> [--intent <intent-id>] [--unit <unit-slug>]
```

| Option | Required | Effect |
|--------|----------|--------|
| `--kind` | yes | `intent`, `unit`, `bolt` or `story` |
| `--slug` | yes | Kebab-case slug of the new id; an ordinal prefix (`001-`) is rejected, and so is an intent slug that already ends with an 8-hex hash |
| `--intent` | kind `bolt` | Intent id; the hash is read from `memory-bank/intents/<intent-id>/requirements.md` |
| `--unit` | kind `bolt` | Unit slug |

Prints the id: `<slug>-<hash>` for an intent, `<unit>-<slug>-<intent-hash>` for a bolt, the slug for a unit or a story. A
bolt of a legacy intent without a hash is refused with exit code `3`. Two calls for the same intent slug return different ids.
Result: `kind`, `id`.

### 3.2 id check

```text
aidlc-git id check --kind intent|unit|bolt|story --id <id> [--intent <intent-id>] [--unit <unit-slug>] [--no-fetch]
```

| Option | Required | Effect |
|--------|----------|--------|
| `--kind`, `--id` | yes | Kind and id to check |
| `--intent` | kinds `unit`, `story`, `bolt` | Owning intent; for a bolt, its hash must equal the hash of the intent |
| `--unit` | kind `story` | Owning unit |
| `--no-fetch` | no | Skip `git fetch --prune` before the check |

Sources: `memory-bank/` of the current tree, `<remote>/<target_branch>` (`git ls-tree`), the trees of local and remote branches, branch
names and the branch names of worktrees. Unit and story ids are checked within their intent and unit. Output: `free`,
`taken` or `incomplete`, followed by one line per location. Exit codes: `0` free, `4` taken, `5` incomplete. Result: `kind`,
`id`, `status`, `locations`, `warnings`.

### 3.3 intent start

```text
aidlc-git intent start --intent <intent-id> [--type feature|fix|hotfix --name <kebab-name>] [--target <branch>]
```

| Option | Required | Effect |
|--------|----------|--------|
| `--intent` | yes | Intent id |
| `--type`, `--name` | on a protected branch | Create the topic branch `<type>/<name>` with `git switch -c` in the current worktree; refused on a topic branch (exit `2`); a `hotfix` topic only from `main` |
| `--target` | no | Target branch of the intent; default: `main` for a `hotfix` topic, otherwise `target_branch` of `memory-bank/git.yaml` |

On a topic branch (`feature/<name>`, `fix/<name>`, `hotfix/<name>`) the current branch is adopted as the topic branch. The
command writes `schema: aidlc-git-state/v2`, `topic_branch`, `target_branch` and `topic_worktree` (the current worktree) into the `git:` block of
`requirements.md` and commits nothing. A second run on the recorded topic branch exits `0` with `already_started: true` and
changes nothing. Exit codes: `0` success; `2` `--type` or `--name` missing on a protected branch, given on a topic branch,
an invalid type, name or branch name; `3` a detached `HEAD`, a current branch that cannot be a topic branch (bolt, work,
release or free-form name), an intent already started on another topic branch, an existing branch `<type>/<name>`, a target
equal to the topic branch or a bolt branch, a missing target branch (neither `refs/heads/<target>` nor
`refs/remotes/<remote>/<target>`); `7` invalid configuration. Result: `intent`, `already_started`, `created`,
`topic_branch`, `target_branch`, `topic_worktree`.

### 3.4 bolt start

```text
aidlc-git bolt start <bolt-id> [--isolated]
```

| Option | Required | Effect |
|--------|----------|--------|
| `<bolt-id>` | yes | Planned bolt; `bolt.md` must exist at the tip of the topic branch |
| `--isolated` | no | Create `bolt/<bolt-id>` and its worktree from the topic tip; implied by `bolt_branches: always` |

Without `--isolated` and with `bolt_branches: when-isolated` the bolt is a session bolt: no branch is created and the `git:`
block of `bolt.md` records the topic branch, the topic worktree, `provider: null` and the topic tip as `base_commit`. With
`--isolated` the block records the provider, `bolt/<bolt-id>`, its worktree and the topic tip, and a `branch-created` event
is added to `construction-log.md`. A regular file named like a bolt id (not a directory) in the bolt scan is ignored
instead of failing with `ENOTDIR`. Exit codes: `0` success; `2` an invalid bolt id; `3` `bolt.md` missing at the topic
tip, a bolt of another intent, a bolt already integrated or already started, a bolt of `requires_bolts` not integrated into
the topic branch (named), a session bolt requested outside the topic worktree or while another session bolt of the intent
is not complete, an existing path or branch, a failed worktree provider; `7` invalid configuration. Result: `bolt`,
`intent`, `mode` (`session` or `isolated`), `provider`, `branch`, `worktree`, `base_commit`.

### 3.5 commit

```text
aidlc-git commit --intent <intent-id> --stage <stage> --summary <text> [--bolt <bolt-id>]
```

| Option | Required | Effect |
|--------|----------|--------|
| `--intent` | yes | Intent id |
| `--stage` | yes | Without `--bolt`: `inception` or `operations`; with `--bolt`: `complete` or a stage slug of the bolt (for example `plan`) |
| `--bolt` | no | Bolt id for construction commits |
| `--summary` | yes | Summary paragraph of the message; must not be empty |

Commits the stage paths on the checked-out branch, which must be the recorded topic branch for `inception` and `operations`
and `git.branch` of the bolt for construction commits (the topic branch for a session bolt). Stage paths: the intent
directory for inception and operations (for inception also the `bolt.md` files whose `intent` is the given intent and
`memory-bank/story-index.md`); for a bolt the bolt directory, the `owned_paths`, the unit directory and, for `complete`,
`requirements.md`. The `complete` message ends with the trailers `Bolt` and `Intent`. The message comes from the templates
and the staged diff; it is validated against the `commit:` rules before the commit. The index is restored when anything
fails before the commit exists. Exit codes: `0` success; `2` an invalid `--stage` without `--bolt`, an invalid id or stage
slug; `3` a protected branch, a detached `HEAD`, a branch that is not the recorded branch, nothing to commit in the stage
paths, a message refused by the rules, an unknown bolt or a bolt of another intent; `7` invalid configuration. Changes
outside the stage paths are not committed and are reported as a warning. Result: `intent`, `bolt`, `stage`, `branch`,
`commit`, `paths` (`kind`, `path`), `warnings`.

### 3.6 integrate

```text
aidlc-git integrate --intent <intent-id> --bolt <bolt-id> [--continue] [--skip-suite --reason <text>]
                    [--summary <text>] [--breaking <text>]... [--verification <text>]...
```

| Option | Effect |
|--------|--------|
| `--intent` | Intent id (required) |
| `--bolt` | Bolt to integrate (required, exit `2` otherwise) |
| `--continue` | Commit the merge of the bolt branch resolved by hand in the topic worktree (section 6.6 of [Git workflow](workflow.md)) |
| `--skip-suite`, `--reason` | Merge without the project suite and record the reason. Human-only: refused (exit `3`) under the worker role; a blank reason, or one of the two options without the other, is a usage error (exit `2`) |
| `--summary` | Summary paragraph of the merge message or the MR/PR |
| `--breaking`, `--verification` | Repeatable; entries of the MR/PR body when `bolt_integration: pr` |

Run from the topic worktree. For a complete session bolt it exits `0` with `mode: session` and merges nothing; for a session
bolt that is not complete it refuses. For an isolated bolt with `bolt_integration: local-merge` it checks that no verify loop
of the bolt or of a session bolt of the intent is active and that both worktrees are clean, merges `bolt/<bolt-id>` with one
`git merge --no-ff` whose message ends with the trailers `Bolt: <bolt-id>` and `Intent: <intent-id>`, and removes the
worktree through its provider and deletes the branch, each removal only after `git merge-base --is-ancestor`. No record
commit is made. A command that was interrupted after the merge finishes the removal when it is run again. A run after a
completed integration exits `0` with "already integrated" and changes nothing. `bolt_integration: pr`: prints the MR/PR
title and body, merges nothing. `--continue` commits the merge started by hand with `git merge --no-ff --no-commit
bolt/<bolt-id>` and staged after resolution. Exit codes: `0` success; `2` `--bolt` missing, the removed `--stage` option
given, `--continue` for a session bolt; `3` the current tree is the worktree of the branch, a dirty worktree, a verify loop
active, nothing to integrate, text refused by the rules, `--continue` without a merge in progress or with unmerged paths or
with a merge of other commits, `--continue` with `bolt_integration: pr`; `6` a merge conflict (the merge is aborted,
`result.conflicts` lists the files and the message gives the steps of section 6.6); `1` a failed removal after the merge
(the merge stays and the message names what remains); `7` invalid configuration. Result for a local merge: `intent`,
`target`, `topic`, `branch`, `mode`, `merge_commit`, `removed`, `paths`, `suite`.

Project suite. After the merge and before it removes the bolt worktree and branch, the command runs the suite of `suite.commands`
(section 3.1 of [Configuration](configuration.md)) on the merge commit in the topic worktree, under the shared test-run lock
and with `timeouts.command_ms` of `memory-bank/verification.yaml`; the commands are read from `memory-bank/git.yaml` of the topic
commit before the merge, so a merged bolt cannot change the suite that checks it, and `--continue` does the same. The result is
recorded with the merge commit in `<git-common-dir>/aidlc/suite-results/<commit>.json`. A failed command, a timeout or an error
of the suite step returns the topic branch to the pre-merge commit, keeps the bolt worktree and branch, and exits `3` naming the
failed command; running `integrate` again runs the suite before anything is removed. `--skip-suite --reason <text>` records a
`skipped` result with the reason instead of running the suite.

### 3.7 sync

```text
aidlc-git sync --intent <intent-id> [--no-fetch]
```

| Option | Required | Effect |
|--------|----------|--------|
| `--intent` | yes | Intent id |
| `--no-fetch` | no | Use the existing `<remote>/<target>` or the local target branch without `git fetch` |

Run from the topic worktree on the topic branch with a clean worktree. Merges the target branch of the intent into the topic
branch with one `--no-ff` merge commit `merge(<intent-id>): merge <target> into <topic>`; when the target is already
contained it reports that the topic is up to date and changes nothing. Refused while any bolt of the intent is in a verify
loop (a phase other than `complete` or `aborted`); the message names the bolts and phases. Exit codes: `0` merged or up to
date; `2` a missing `--intent`; `3` not on the topic branch, a dirty worktree, an active verify loop, a missing target
branch, a refused merge message; `5` the fetch failed (nothing merged); `6` a merge conflict (the merge is aborted,
`result.conflicts` lists the files); `7` invalid configuration. Result: `intent`, `topic`, `target`, `source`,
`merge_commit` (`null` when up to date), `paths`.

### 3.8 status

```text
aidlc-git status [--intent <intent-id>]
```

Reports, for the intent or for every intent of the current tree, the topic branch and the bolts with provider, branch,
worktree and state: `integrated`, `unmerged`, `missing`, `legacy` or `unknown`. Whether a bolt is integrated is read from the
history of the topic branch (the trailer `Bolt: <bolt-id>`); a session bolt reports the topic branch as its branch. Records
come from the current tree, from every worktree and from the tips of the branches the records name, in that order of
precedence. When the record is held only outside the current tree, the deciding record is chosen by content, not by the
order of the worktrees: a record of schema v2 first, then the worktree named by `topic_worktree` or holding the topic
branch of the block, then path order; `integrate` uses the same order. A record that is not v2 or cannot be parsed is
refused with the conversion instruction and, appended, the file and the parse error. Intents without a `git:` block are
marked `(legacy)`. Text output: `intent <id>`, then one line for the topic
branch and one per bolt. Result: `intents`, `warnings`. Exit codes: `0` unless the intent is not found (`3`) or the
configuration is invalid (`7`).

### 3.9 intent finish

```text
aidlc-git intent finish [<intent-id>] [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]
```

Run on the topic branch (in the topic worktree). Fetches (unless `--no-fetch`), runs the completion checks and, if all pass,
writes `memory-bank/intents/<intent-id>/merge-request.md`. Checks: every bolt and unit complete; every bolt with a `git:`
block integrated into `HEAD` (a commit with the trailer `Bolt: <bolt-id>`; the integration history is read with
`--grep` filters on the trailer and on the integration subject, and a failed or oversized read is a refusal naming the
ref); no unmerged bolt branch of the intent, including `bolt/<directory name>` of every bolt record of the intent also
when the record names no branch (the id is the directory name, never parsed from a branch name); mirrored
`docs/en` and `docs/ru` paths and README files for the changed paths; no added line in the diff against
`<remote>/<target>` that matches `commit.forbidden_patterns` outside `.claude/`, `.specsmd/`, `memory-bank/`, `CLAUDE.md`,
`CLAUDE.local.md`. A failed check never hides another: every failure is reported with its evidence and the command exits
`3` with `result.failures` (fields `check`, `message`, `path`, `line`, `pattern`, `branch`, `bolt`, `unit`). A bolt without a
`git:` block only produces a warning. Exit codes: `0` success; `3` failed checks or a missing target branch; `5` the fetch
failed; `7` invalid configuration. Result: `intent`, `topic`, `base`, `file`, `title`, `warnings`, `suite`.

Project suite. After the completion checks the command requires a passing suite result for the tip of the topic branch. A
`passed` result recorded for the exact tip is reused without a new run; with no result, a `failed` or `skipped` result, or a
result of an older commit (a later commit invalidates it), the suite of `suite.commands` runs on the tip. A failure exits `3`,
names the failed command and writes no MR/PR file. The suite runs and records a result only in a clean topic worktree:
uncommitted changes refuse the command, so a result always describes the committed tip. Ignored untracked paths listed in
`suite.trusted_ignored_paths` do not count as changes.

Check configuration. When the topic branch changes `.golangci.yml`, ESLint configuration (`eslint.config.*`, `.eslintrc*`) or
`tsconfig*.json`, the MR/PR file lists these paths in a section "Check configuration changes" that is never condensed.

The body of the MR/PR file stays within `merge_request.body_max_length` (default 65536 characters, see
[Configuration](configuration.md), section 3.4). When the full body is longer, the changes section is condensed step by
step, each step only if the previous result is still too long: (1) files under `memory-bank/` that belong to other bolts
and intents than the finished one are replaced by one summary line (a bolt belongs to the intent when its id ends with `-`
and the intent hash; an intent directory belongs only when its name equals the intent id); (2) modules with more than
`merge_request.module_files_threshold` files are listed as counts per status and directory; (3) every module is listed as
counts; (4) one total line. Counts are printed in the order A, M, D, T, U, X and kinds without changes are omitted. When
even the total line does not fit, the command exits `3` naming the limit and `body_max_length`. The full per-file list is
never lost: the frontmatter of the MR/PR file holds the key `files` with one `<kind> <path>` entry per file, validated
when the file is read. The same applies to the documents of `release` and `hotfix`.

### 3.10 pr prepare

```text
aidlc-git pr prepare --intent <intent-id> [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]
```

Writes the same MR/PR file as `intent finish` without the completion checks. The result adds `body`.

### 3.11 publish

```text
aidlc-git publish (--intent <intent-id> | --release <version> | --hotfix <name>) [--confirm]
```

Exactly one selector is required (exit `2`). Without `--confirm` it prints the commands it would run and changes nothing;
with `--confirm` it runs them in order: push of the source branch, push of the tag (release and hotfix), one `pr_tool` call
per MR/PR file. Refuses (exit `3`) when the source branch is protected or has no registered worktree, when an MR/PR file is
missing or names another source or target, when the tag is missing or is not an ancestor of the source tip, when `pr_tool` is a
relative path with a separator, or when one argument exceeds 131071 bytes. Re-running `publish --intent --confirm` when the
topic branch is already pushed at the same commit and an open MR/PR from the topic branch to the target branch exists skips
those steps and creates no second MR/PR; a remote topic branch that differs from the local tip by a non-fast-forward fails
without force. A failing step exits `1` and prints the failure report: the finished steps, the failed step with the git or
`pr_tool` error, the MR/PR URL when it exists and the remaining commands. Result: `confirmed`, `pushed`, `commands`,
`source`, `tag`, `merge_requests` (`target`, `title`, `file`).

This command is human-only with one exception: `aidlc-git publish --intent <intent-id> --confirm` is delegated to the main
session of an intent at level `autonomous` for an allowed target (see [Git workflow](workflow.md), section 6.8, and
[hooks.md](hooks.md)). Release, hotfix and targets in `main` stay human-only. Under a worker role `publish --confirm`
exits `3` with the worker-role refusal before any git or `pr_tool` call and before any file write; the dry run without
`--confirm` stays available.

### 3.12 pr merge

```text
aidlc-git pr merge --intent <intent-id> [--confirm]
```

| Option | Required | Effect |
|--------|----------|--------|
| `--intent` | yes | Intent id; its `git:` block must record `topic_branch` and `target_branch`, and the target must differ from the topic branch |
| `--confirm` | no | Check the preconditions and run the merge; without it the command is a dry run |

Without `--confirm` the command prints the preconditions with their state and the exact `pr_tool` merge command, makes no
remote write and never polls CI; it exits `0` when all preconditions hold and non-zero otherwise (a pending check counts
as a failed condition in the dry run). With `--confirm` it checks the preconditions in order and stops at the first
failure with exit code `3`, naming the failed precondition:

1. exactly one open MR/PR from `topic_branch` to `target_branch` of the intent exists (`pr list --head <topic> --base
   <target> --state open --json number,url,headRefOid,mergeable` for `gh`);
2. the head commit of the MR/PR equals the local topic tip and the remote topic branch tip (`<sha>`);
3. a passing local suite result exists for `<sha>` in `<git-common-dir>/aidlc/suite-results/<sha>.json`; when it is
   missing, failed or skipped the command refuses, names `aidlc-git intent finish` and the suite command, and does not run
   the suite itself;
4. the MR/PR is mergeable without conflicts with the target branch (`mergeable` is `MERGEABLE` for `gh`);
5. the CI gate holds. The checks of the head commit are read through `pr_tool` (`pr checks <number> --json name,state`
   for `gh`). `success`, `skipped` and `neutral` pass; a pending check (`pending`, `in_progress`, `queued`, `waiting`,
   `requested`, `expected`) is polled at intervals of at least 10 s until all checks finish or `merge_request.ci_wait_ms`
   (default `1800000`) elapses, which stops the merge and names the pending checks; a failed check (`failure`, `cancelled`,
   `timed_out`, `action_required`, `startup_failure`, `stale`, `error`) stops the merge and names the check; no checks
   with `merge_request.require_ci: true` (default) stops the merge and names the key, while with `require_ci: false` no
   checks satisfy the gate. The keys are described in [Configuration](configuration.md), section 3.4.

When all preconditions hold, the command runs `gh pr merge <number> --merge --match-head-commit <sha>` for `gh`, or
`glab mr merge <iid> --sha <sha> --yes` for `glab`, and prints the MR/PR URL and the merge commit. The argument vector
never contains `--admin`, `--auto`, `--squash`, `--rebase` or `--delete-branch`; the merge style is always a merge
commit and remote branch protection is not bypassed. A failure of `pr_tool` exits `1` and prints the failure report: the
finished steps, the failed step with the tool error, the MR/PR URL when it exists and the remaining commands. An intent
without a `git:` block, an unknown intent id or a target equal to the topic branch is refused (exit `3`) before any
`pr_tool` call. The command never retries with other flags, never force-pushes, rebases, closes or edits the MR/PR after a
failure, and the MR/PR stays open. Under a worker role `pr merge --confirm` exits `3` with the worker-role refusal before
any git or `pr_tool` call and before any file write; the dry run without `--confirm` stays available. Exit codes: `0`
success; `2` a missing `--intent`; `3` a failed precondition, a worker-role refusal, an unknown intent, an intent without
a `git:` block or a target equal to the topic branch; `1` a failed merge call; `7` invalid configuration. The result
reports the preconditions with their state, the MR/PR URL and the merge commit.

### 3.13 release start, release finish

```text
aidlc-git release start --version <semver>
aidlc-git release finish [--version <semver>] [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]
```

`start`: `release/<version>` from `<remote>/<target_branch>` with its worktree; refuses an existing branch or tag; exit `5` on a
failed fetch. `finish`: creates the annotated local tag `v<version>` and writes `to-main.md` and `to-<target>.md` under
`memory-bank/releases/<version>/`. The version defaults to the current `release/<version>` branch. Refuses a missing branch
or worktree, a dirty worktree, an existing tag, an invalid SemVer (`MAJOR.MINOR.PATCH`, no leading zeros) and a missing
target branch; a failed write deletes the tag again (exit `1`). Result of `start`: `kind`, `branch`, `worktree`, `provider`,
`base_commit`; of `finish`: `kind`, `branch`, `tag`, `files`, `merge_requests`.

### 3.14 hotfix start, hotfix finish

```text
aidlc-git hotfix start --name <slug>
aidlc-git hotfix finish --version <semver> [--name <slug>] [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]
```

As the release commands, with `hotfix/<name>` created from `<remote>/main`, `--version` required for `finish`, `--name`
defaulting to the current `hotfix/<name>` branch, and the files under `memory-bank/hotfixes/<name>/`.

### 3.15 config init

```text
aidlc-git config init [--commit-type <type>]... [--scope required|optional] [--body-required]
                      [--forbidden-pattern <regex>]... [--language en|ru|any] [--style <text>]
```

Writes `memory-bank/git.yaml` with the defaults of every key and the given values of the `commit:` section; omitted options
take the defaults of [Configuration](configuration.md). The written file is validated before it is published. Refuses (exit
`3`) when the file exists, even as a dangling link; the existing file is never replaced. Invalid option values exit `2`. A warning is
logged when `merge` is not among the given types: tool-generated `merge(<scope>)` titles stay valid, hand-written merge
commits are refused. Result: `file`, `config`, `warnings`.

### 3.16 hooks

```text
aidlc-git hooks install | uninstall | status
```

See [Guard rules and repository hooks](hooks.md), section 5.

## 4. Related documents

- [Git workflow](workflow.md) (including the conversion of old git blocks), [Configuration](configuration.md), [Guard rules and repository hooks](hooks.md).
- [Configuration reference of the verified loop](../verification/configuration.md): `aidlc-gate` commands and exit codes.
