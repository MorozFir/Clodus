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
| `1` | `ERROR` | Unexpected error, a failed step of `publish --confirm`, a failed write of release or hotfix files, a failed `integrate` record or removal; the message names the step and what remains |
| `2` | `USAGE` | Invalid or missing arguments, an invalid slug or id, an unknown option value |
| `3` | `REFUSED` | The request is valid but the repository state or a rule forbids it; nothing is changed beyond what the message states |
| `4` | `TAKEN` | `id check`: the id exists |
| `5` | `INCOMPLETE` | A prerequisite failed, for example `git fetch --prune` (`id check`: the remaining sources were still checked) |
| `6` | `CONFLICT` | `integrate`: the merge conflicts; the merge was aborted |
| `7` | `CONFIG` | `memory-bank/git.yaml` is invalid; the message lists the JSON path of every error |

After any refused or failed command the repository is clean and on the commit it had before the command, with the reason
in the output.

## 3. Commands

| Command | Purpose |
|---------|---------|
| `id new`, `id check` | Generate and check ids |
| `topic start` | Topic branch, topic worktree, inception branch and worktree |
| `stage start` | Branch and worktree of the inception or operations stage |
| `bolt start` | Branch and worktree of a planned bolt |
| `commit` | Commit the artifacts of a stage |
| `integrate` | Merge a work branch into the topic branch |
| `status` | Branches, worktrees and merge state of intents |
| `intent finish` | Completion checks of an intent and the MR/PR file of the topic branch |
| `pr prepare` | The MR/PR file of the topic branch without completion checks |
| `publish` | Push and open the MR/PR (dry run without `--confirm`) |
| `release start`, `release finish` | Release flow |
| `hotfix start`, `hotfix finish` | Hotfix flow |
| `config init` | Write `memory-bank/git.yaml` |
| `hooks install`, `hooks uninstall`, `hooks status` | Repository git hooks (see [hooks.md](hooks.md)) |

Commands that read the configuration refuse with exit code `7` when `memory-bank/git.yaml` is invalid. Every command refuses
with exit code `3` outside a git repository. Options of commands marked "required" are validated first (exit code `2`).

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

Sources: `memory-bank/` of the current tree, `<remote>/<base>` (`git ls-tree`), the trees of local and remote branches, branch
names and the branch names of worktrees. Unit and story ids are checked within their intent and unit. Output: `free`,
`taken` or `incomplete`, followed by one line per location. Exit codes: `0` free, `4` taken, `5` incomplete. Result: `kind`,
`id`, `status`, `locations`, `warnings`.

### 3.3 topic start

```text
aidlc-git topic start --type feature|fix|hotfix --name <name> --intent <intent-id>
```

| Option | Required | Effect |
|--------|----------|--------|
| `--type` | yes | Topic type; `release` branches are created by `release start` |
| `--name` | yes | Kebab-case name of the topic; the branch is `<type>/<name>` |
| `--intent` | yes | Intent id; used in the name of the inception branch |

Fetches, creates the topic branch from `<remote>/<base_branch>` (`<remote>/main` for `hotfix`), its worktree, the inception
branch and its worktree; writes the `git:` block of `requirements.md` and the `branch-created` events of
`inception-log.md`. Refuses (exit `3`) when a branch or a worktree path exists, when the base ref is missing, or when the
inception branch cannot be created (the topic branch and its worktree are then removed). Exit `5` when the fetch fails.
Result: `intent`, `provider`, `topic` and `inception` with `provider`, `branch`, `worktree`, `base_commit`.

### 3.4 stage start

```text
aidlc-git stage start --intent <intent-id> --stage inception|operations
```

Creates the work branch `<topic>--<stage>--<intent-id>` and its worktree from the topic tip, records
`<stage>_branch`, `<stage>_worktree` and `<stage>_provider` in `requirements.md` and an event in `<stage>-log.md`. Refuses
(exit `3`) when the stage branch is already recorded or exists, or when the topic branch is missing. A `--stage` value other
than `inception` and `operations` exits `2`. Result: `intent`, `stage`, `provider`, `branch`, `worktree`, `base_commit`.

### 3.5 bolt start

```text
aidlc-git bolt start <bolt-id>
```

Creates the construction branch `<topic>--construction--<bolt-segment>--<intent-id>` and its worktree from the topic tip.
The plan is the `bolt.md` at the tip of the topic branch. Records `provider`, `branch`, `worktree`, `base_commit` and
`integrated_commit: null` in the `git:` block of `bolt.md` and an event in `construction-log.md`. Refuses (exit `3`) when
`bolt.md` is missing at the topic tip, the bolt belongs to another intent, the bolt is already integrated or started, or a
bolt of `requires_bolts` is not integrated into the topic branch (the missing bolts are named). Result: `bolt`, `intent`,
`provider`, `branch`, `worktree`, `base_commit`.

### 3.6 commit

```text
aidlc-git commit --intent <intent-id> --stage <stage> --summary <text> [--bolt <bolt-id>]
```

| Option | Required | Effect |
|--------|----------|--------|
| `--intent` | yes | Intent id |
| `--stage` | yes | Without `--bolt`: `inception` or `operations`; with `--bolt`: `complete` or a stage slug of the bolt (for example `plan`) |
| `--bolt` | no | Bolt id for construction commits |
| `--summary` | yes | Summary paragraph of the message; must not be empty |

Commits the stage paths on the checked-out branch, which must be the recorded branch of the intent stage or of the bolt. Stage
paths: the intent directory for inception and operations (for inception also the `bolt.md` files whose `intent` is the given intent and
`memory-bank/story-index.md`); for a bolt the bolt directory, the `owned_paths`, the unit
directory and, for `complete`, `requirements.md`. The message comes from the templates and the staged diff; it is validated
against the `commit:` rules before the commit. The index is restored when anything fails before the commit exists. Refuses
(exit `3`) on protected branches, on a detached `HEAD`, on a branch that is not the recorded branch, when the stage paths hold
nothing to commit, and when the message is refused by the rules. Changes outside the stage paths are not committed and are
reported as a warning. Result: `intent`, `bolt`, `stage`, `branch`, `commit`, `paths` (`kind`, `path`), `warnings`.

### 3.7 integrate

```text
aidlc-git integrate --intent <intent-id> (--stage inception|operations | --bolt <bolt-id>)
                    [--summary <text>] [--breaking <text>]... [--verification <text>]...
```

| Option | Effect |
|--------|--------|
| `--intent` | Intent id (required) |
| `--stage`, `--bolt` | Exactly one is required (exit `2` otherwise) |
| `--summary` | Summary paragraph of the merge message or the MR/PR |
| `--breaking`, `--verification` | Repeatable; entries of the MR/PR body when `bolt_integration: pr` |

Run from the topic worktree. `bolt_integration: local-merge`: checks that both worktrees are clean, merges with
`git merge --no-ff`, records `integrated_commit` and the event in a record commit, removes the worktree through its provider
and deletes the branch, each removal only after `git merge-base --is-ancestor`. A command that was interrupted after the
record commit finishes the removal when it is run again. A run after a completed integration (the branch is gone and the integration is recorded) exits `0` with
"already integrated" and changes nothing. `bolt_integration: pr`: prints the MR/PR title and body, merges
nothing. Refuses (exit `3`) when the current tree is the worktree of the branch, a worktree is dirty, there is nothing to
integrate, the text is refused by the rules, or the file that holds the record is not reachable. Exit `6` with
`result.conflicts` on a merge conflict (the merge is aborted). Result for a local merge: `intent`, `target`, `topic`,
`branch`, `mode`, `merge_commit`, `integrated_commit`, `record_commit`, `removed`, `paths`.

### 3.8 status

```text
aidlc-git status [--intent <intent-id>]
```

Reports, for the intent or for every intent of the current tree, the topic, inception and operations branches and the bolts
with provider, branch, worktree and state: `integrated`, `unmerged`, `missing`, `legacy` or `unknown`. Records come from
the current tree, from every worktree and from the tips of the work branches, in that order of precedence. Intents without
a `git:` block are marked `(legacy)`. Text output: `intent <id>`, then one line per stage branch and per bolt. Result:
`intents`, `warnings`. Exit `0` unless the intent is not found or the configuration is invalid.

### 3.9 intent finish

```text
aidlc-git intent finish <intent-id> [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]
```

Run on the topic branch (in the topic worktree). Fetches (unless `--no-fetch`), runs the completion checks and, if all pass,
writes `memory-bank/intents/<intent-id>/merge-request.md`. Checks: every bolt and unit complete; every bolt with a `git:`
block integrated into `HEAD`; recorded stages integrated; no unmerged work branch of the intent; mirrored `docs/en` and
`docs/ru` paths and README files for the changed paths; no added line in the diff against `<remote>/<base>` that matches
`commit.forbidden_patterns` outside `.claude/`, `.specsmd/`, `memory-bank/`, `CLAUDE.md`, `CLAUDE.local.md`. A failed check
never hides another: every failure is reported with its evidence and the command exits `3` with `result.failures` (fields
`check`, `message`, `path`, `line`, `pattern`, `branch`, `bolt`, `unit`). A bolt without a `git:` block only produces a
warning. Result: `intent`, `topic`, `base`, `file`, `title`, `warnings`.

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
relative path with a separator, or when one argument exceeds 131071 bytes. A failing step exits `1` and names the failed
command, the finished commands and the commands that remain. Result: `confirmed`, `pushed`, `commands`, `source`, `tag`,
`merge_requests` (`target`, `title`, `file`). This command is human-only (see [hooks.md](hooks.md)).

### 3.12 release start, release finish

```text
aidlc-git release start --version <semver>
aidlc-git release finish [--version <semver>] [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]
```

`start`: `release/<version>` from `<remote>/<base_branch>` with its worktree; refuses an existing branch or tag; exit `5` on a
failed fetch. `finish`: creates the annotated local tag `v<version>` and writes `to-main.md` and `to-<base>.md` under
`memory-bank/releases/<version>/`. The version defaults to the current `release/<version>` branch. Refuses a missing branch
or worktree, a dirty worktree, an existing tag, an invalid SemVer (`MAJOR.MINOR.PATCH`, no leading zeros) and a missing
target branch; a failed write deletes the tag again (exit `1`). Result of `start`: `kind`, `branch`, `worktree`, `provider`,
`base_commit`; of `finish`: `kind`, `branch`, `tag`, `files`, `merge_requests`.

### 3.13 hotfix start, hotfix finish

```text
aidlc-git hotfix start --name <slug>
aidlc-git hotfix finish --version <semver> [--name <slug>] [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]
```

As the release commands, with `hotfix/<name>` created from `<remote>/main`, `--version` required for `finish`, `--name`
defaulting to the current `hotfix/<name>` branch, and the files under `memory-bank/hotfixes/<name>/`.

### 3.14 config init

```text
aidlc-git config init [--commit-type <type>]... [--scope required|optional] [--body-required]
                      [--forbidden-pattern <regex>]... [--language en|ru|any] [--style <text>]
```

Writes `memory-bank/git.yaml` with the defaults of every key and the given values of the `commit:` section; omitted options
take the defaults of [Configuration](configuration.md). The written file is validated before it is published. Refuses (exit
`3`) when the file exists, even as a dangling link; the existing file is never replaced. Invalid option values exit `2`. A warning is
logged when `merge` is not among the given types: tool-generated `merge(<scope>)` titles stay valid, hand-written merge
commits are refused. Result: `file`, `config`, `warnings`.

### 3.15 hooks

```text
aidlc-git hooks install | uninstall | status
```

See [Guard rules and repository hooks](hooks.md), section 5.

## 4. Related documents

- [Git workflow](workflow.md), [Configuration](configuration.md), [Guard rules and repository hooks](hooks.md).
- [Configuration reference of the verified loop](../verification/configuration.md): `aidlc-gate` commands and exit codes.
