# Guard rules and repository hooks

[Русский](../../ru/git/hooks.md)

## 1. Purpose

The git rules of the project are enforced in two places that share one implementation: the Bash guard of `aidlc-hook`,
which checks every Bash command of a session before it runs, and the repository git hooks `commit-msg`, `pre-commit` and
`pre-push`, which apply the same rules to developers in any terminal. This guide lists the rules, explains how to install
and remove the hooks, how to read a refusal, and how to resolve a conflict reported by `aidlc-git integrate`. The lifecycle
is described in [Git workflow](workflow.md), the commands in [Command reference](cli.md), the rule settings in
[Configuration](configuration.md).

## 2. Where the rules come from

| Rule input | Source |
|------------|--------|
| Protected branches, remote | `protected_branches`, `remote` of `memory-bank/git.yaml` |
| Commit message rules | `commit:` section of `memory-bank/git.yaml` |
| Branch name pattern | one classifier shared with `aidlc-git` (`feature/<name>`, `fix/<name>`, `hotfix/<name>`, `release/<major>.<minor>.<patch>`, bolt branches `bolt/<bolt-id>`) |

Changing these settings changes the Bash guard, the hooks and the `aidlc-git` validators together, without code changes. When
`memory-bank/git.yaml` is invalid, the guard and the hooks refuse the command they would check and print the path of each
error.

## 3. Bash guard

The guard runs as the `PreToolUse` hook of the `Bash` tool (`aidlc-hook pre-tool-use`, wiring in
[Verification configuration](../verification/configuration.md)). It parses the command line, including the single level of
`bash -c` and `eval`, and denies a command with a message `git guard [<rule>]: <reason>: <command>; <what to do>`; the
`autonomy-level` rule below uses `<path>: <why>; <what to do>`. The calls
of `aidlc-git` and `aidlc-gate` themselves are not blocked: the guard sees only the outer command, and the CLI applies its
own checks. The guard is best effort: indirect calls (`xargs git`, scripts, aliases) are not inspected, and the repository
hooks are the backstop for them.

| Rule | Denied |
|------|--------|
| `protected-branch` | On a protected branch (the current branch is read from the repository): `commit`, `merge`, `rebase`, `reset`, `cherry-pick`, `revert`, `am`, `pull`. Allowed on a protected branch: `git merge --ff-only <remote>/<branch>` and `git pull --ff-only` from the remote for the branch itself. Also denied: `git branch` deleting, moving, copying over or force-creating a protected branch; `git rebase` of a protected branch operand; `git push` to a protected branch (explicit, implicit from the current branch, wildcard, `--all`, `--mirror`) |
| `branch-name` | Creating a branch (`git branch`, `git checkout -b/-B`, `git switch -c/-C`, `git worktree add -b`) whose name is not a topic, release, hotfix or bolt branch name, or is a protected name; the message lists the expected forms |
| `force-push` | `git push` with `--force`, `--force-with-lease`, `--force-if-includes` or a `+` refspec |
| `commit-message` | `git commit` whose inline message (`-m`, `--message`, `-F`, `--file`, `--trailer`, standard input) does not pass the `commit:` rules: not `<type>(<scope>): <summary>`, a type outside `commit.types`, a missing scope or body, a match of `commit.forbidden_patterns` (attribution signatures among them), a message that is not statically known (shell expansion, command substitution) or a message file that an earlier command of the same line may write |
| `hooks-config` | Changing `core.hooksPath` or `aidlc.hooksInstalled` (`git config`, `-c`, `--config-env`, environment variables of git configuration) and skipping hooks with `--no-verify` or `commit -n` on `commit`, `merge`, `cherry-pick`, `revert`, `am` and `push`; the hooks are managed only by `aidlc-git hooks install` and `uninstall` |
| `human-only` | `aidlc-git publish --confirm`, `aidlc-git pr merge --confirm`, raw `git push`, `gh pr create`, `gh pr merge`, `glab mr create` and `glab mr merge`: publishing and merging are run by the developer, not by a role run. At intent level `autonomous` from the main session only `aidlc-git publish --intent <id> --confirm` and `aidlc-git pr merge --intent <id> --confirm` are allowed, for an allowed target (not a protected branch other than `target_branch`); `publish --release`, `publish --hotfix`, targets in `main`, role runs and the raw tools stay denied at every level. In the main session below `autonomous` the message asks the developer to run the command with the `!` prefix and adds that level `autonomous` of the intent allows the two commands. A `gh`, `glab` or `aidlc-git` line whose command path, its `pr`/`mr` action or a word that may become `--confirm` is known only at run time (a variable, command substitution, glob or brace expansion) is denied as an unreadable push-mr command: the guard cannot tell whether the line publishes |
| `autonomy-level` | A session write that changes the autonomy level: a native `Edit`, `Write`, `MultiEdit` or `NotebookEdit` of `memory-bank/intents/<id>/requirements.md` or `memory-bank/autonomy.yaml` whose value cannot be computed or differs before and after the call, and a shell write (redirect, `tee`, `sed -i`, `cp`, `mv`, `rm` and the like) of those files or of a directory that holds them. The denial names the path and ends `only the developer changes the autonomy level, from the terminal: ! aidlc-run autonomy set (--intent <id> | --project) --level <level> --set-by <name>` |
| `unresolvable` | A git command line the guard cannot check statically: a subcommand or a branch operand of `checkout`, `switch`, `branch`, `rebase` produced by an expansion; a global option of an unknown form; an option that decides over a protected branch and is not literal; `((`, `$((` or an open `${ }` whose text holds the words `git` or `gh` and cannot be classified as arithmetic. Arithmetic text is read the way bash reads it: every `$(` and backtick in it is a command substitution whose command is checked, quotes do not hide it, and `((` is arithmetic only when the matching `))` closes adjacent; otherwise it is two nested subshells. Plain arithmetic without git (`(( i++ ))`, `x=$(( a + 1 ))`, `16#gh`) is allowed |

The delegated delivery of `human-only` applies only when all of these hold: the caller is the main session (no subagent
`agentId` and no worker `AIDLC_ROLE`), the command is literally `aidlc-git publish --intent <id> --confirm` or `aidlc-git
pr merge --intent <id> --confirm` with one static `--intent` value (not a variable or substitution, and no second
`--intent` or second delivery command on the line), the effective level of that intent is `autonomous`, and the target
branch of the intent is allowed (not a protected branch other than `target_branch` of `memory-bank/git.yaml`; with this
project `main` is denied and `dev` and non-protected branches are allowed). An unreadable intent, level or target, an
invalid `git.yaml` or several delivery commands on one line deny. `aidlc-run decide-allowed --kind push-mr --command
"<command line>"` uses the same predicate and gives the same answer as the hook; `--kind push-mr` without `--command`
stays a human decision. Raising the level stays a human decision.

The limits of `human-only` and `autonomy-level`: a script file is not read, so a publish or a level write inside one is
outside the guard; a write target held in a variable (`tee "$OUT"`) is not resolved; and global options in front of the
`aidlc-git` command path (`aidlc-git --log-level debug publish --confirm`) are read as another command, so such a line is
not classified as a publish or a merge.

A denied command line runs no part of the command. Commit with `-F <path>` of a message file written by an earlier,
separate tool call, or with a plain `-m` text, and use `aidlc-git commit` for stage commits so that messages come from the
templates.

## 4. Repository git hooks

The tracked hooks are in `integrations/specsmd/githooks/`: `commit-msg`, `pre-commit` and `pre-push`. Each is a POSIX `sh`
script that runs `integrations/specsmd/dist/bin/aidlc-hook.js git-hook <name>` of the package that contains the script, so
the hook works in every linked worktree. When the package is not built, the hook refuses with
`git hook [<name>]: <path> is missing; run "npm ci" and "npm run build -w integrations/specsmd" in the repository, or run
"aidlc-git hooks uninstall"`.

| Hook | Check | Refusal rule |
|------|-------|--------------|
| `commit-msg` | The message file passes the `commit:` rules, with the cleanup mode that git applies (comment lines, scissors line) | `commit-message` |
| `pre-commit` | The checked-out branch is not protected and its name is a topic, release, hotfix or bolt branch name; a detached `HEAD` (rebase, bisect) is accepted. The added lines of the staged diff pass the commit scans of section 4.1 | `protected-branch`, `branch-name`, `secret`, `unicode`, `personal-path` |
| `pre-push` | For each updated branch ref: deleting a protected branch, pushing to a protected branch or to a branch with an invalid name, and every update that is not a fast-forward (the remote commit must be present locally and an ancestor of the pushed commit) | `protected-branch`, `branch-name`, `force-push` |

Refusals are printed as `git hook [<rule>]: <reason>` on stderr. A hook exits `0` when it accepts, `1` when it refuses or
fails (an invalid `git.yaml`, a missing repository, an evaluation error) and `2` on a usage error. Tags and other refs are
not checked by `pre-push`. The hooks never install themselves: nothing is installed by `npm ci`, the build or a skill.

### 4.1 Commit scans

`pre-commit` scans the added lines of the staged diff. Every refusal prints `git hook [<rule>]: <reason>`, then one line
`<file>:<line>: <finding>` per match. A matched value is never printed, and a path that itself has the shape of a secret is
printed as `(path withheld)`. A scan that cannot read the rule catalog, the allow-list or the index refuses the commit.

| Rule | Checked | Scope | Printed |
|------|---------|-------|---------|
| `secret` | Rule set of `internal/research/guard/secret-rules.json`, shared by the Go guard and the TypeScript hook; a shared fixture test keeps both in step | Every staged path except the reviewed allow-list | file, line, rule id |
| `unicode` | Bidirectional controls and zero-width characters (U+061C, U+200B to U+200F, U+202A to U+202E, U+2060, U+2066 to U+2069, U+FEFF); Cyrillic and other ordinary text pass | `.claude/`, `.codex/`, `.specsmd/`, `agents/`, `memory-bank/standards/`, files named `CLAUDE.md` | file, line, code point `U+XXXX` |
| `personal-path` | `/home/<name>`, `/Users/<name>`, `C:\Users\<name>`; placeholders such as `<name>`, `$USER`, `user` pass | `docs/`, `README*.md`, `.claude/`, `agents/`, `deploy/`, `scripts/`; `memory-bank/` is not scanned because it records worktree paths | file, line |

Reviewed sample paths are excluded from the `secret` rule only, through `memory-bank/secret-scan-allow.yaml` (schema
`secret-scan-allow/v1`, a list `paths` of entries with `path` and a non-empty `reason`). A path is a literal
repository-relative file or directory without `.`, `..` or empty components; the file is read from the index, and a
malformed file refuses the commit.

When `gitleaks` of the pinned version 8.24.2 is on `PATH`, it scans the same staged changes with its default rules and the
allow-list paths; its output is withheld, because it may quote a secret. A finding or a failure of it refuses the commit.
When it is absent or of another version, the hook prints one notice and the built-in rules alone decide.

## 5. Installation and removal

```sh
aidlc-git hooks install
aidlc-git hooks status
aidlc-git hooks uninstall
```

| Command | Effect | Refusal (exit `3`) |
|---------|--------|--------------------|
| `hooks install` | Sets the local `core.hooksPath` to `integrations/specsmd/githooks` and the marker `aidlc.hooksInstalled`; running it again changes nothing | `core.hooksPath` already points elsewhere or in a non-local scope; a hook file is missing |
| `hooks uninstall` | Removes `core.hooksPath` and the marker when the path is the tracked directory and the scope is local | `core.hooksPath` points elsewhere or in a non-local scope; nothing is changed |
| `hooks status` | Prints the state and the problems | states `changed`, `missing` and `incomplete` exit `3` |

The state reported by `hooks status`:

| State | Meaning | Exit |
|-------|---------|------|
| `installed` | `core.hooksPath` is the tracked directory and the three hooks are executable files | `0` |
| `not-installed` | `core.hooksPath` is not set | `0` |
| `foreign` | `core.hooksPath` is set to another directory; it is not changed | `0` |
| `changed` | The marker is set, but `core.hooksPath` points elsewhere | `3` |
| `missing` | The marker is set, but `core.hooksPath` is not set | `3` |
| `incomplete` | A hook file is missing or not executable | `3` |

A hook file counts as executable when its owner executable bit is set, as git checks it; group and other bits do not
matter, so the state does not depend on the umask of the checkout.

`core.hooksPath` is stored in the local configuration of the repository, which linked worktrees share. If another tool
already manages `core.hooksPath`, `hooks install` refuses and leaves it as it is: remove the other setting or run its own
uninstall first.

## 6. Troubleshooting

| Symptom | Cause | Action |
|---------|-------|--------|
| `git guard [protected-branch]: git commit changes the protected branch "dev"` or `git hook [protected-branch]: a commit on the protected branch ...` | The checked-out branch is `main`, `dev` or another protected branch | Create the topic branch with `aidlc-git intent start --type ... --name ...`, work on it or in a bolt worktree, reach `dev` through an MR/PR |
| `git guard [branch-name]: ... expected feature/<name>, fix/<name>, ...` | A branch with a free-form name | Use `aidlc-git intent start`, `bolt start --isolated`, `release start` or `hotfix start`; they create valid branches. Branches created by `intent start` and `bolt start` follow `<type>/<name>` and `bolt/<bolt-id>` |
| `git guard [commit-message]: ... subject must have the form <type>(<scope>): <summary>` / `type "x" is not in commit.types` / `scope is required` | The message does not follow the rules | Rewrite the message as `<type>(<scope>): <summary>` with an allowed type, or use `aidlc-git commit` |
| `... message matches forbidden pattern <regex>` | The text contains an attribution signature or another `commit.forbidden_patterns` match | Remove the matching text; do not add the signature |
| `git guard [commit-message]: ... is not statically known` | The message comes from a shell expansion or a file that the same line writes | Write the message file in an earlier, separate call and pass its literal path with `-F`, or use `-m` with plain text |
| `git guard [force-push]` or `git hook [force-push]: ... is not a fast-forward` | A history rewrite would be pushed | Fetch, merge the remote branch instead of rewriting, and push without `--force` |
| `git guard [human-only]: ...` | A delivery command from a role run, at a level below `autonomous`, for a denied target (`main`), with a non-static or repeated `--intent`, a raw `git push` / `gh pr create\|merge` / `glab mr create\|merge`, or an expanded command path, action or `--confirm` word of `gh`, `glab` or `aidlc-git` | Below `autonomous` the developer runs `aidlc-git publish --intent <id> --confirm` or `aidlc-git pr merge --intent <id> --confirm` with `!`, or raises the intent level to `autonomous` from the terminal; raw tools, release/hotfix and targets in `main` stay with the developer. Write an expanded push-mr command literally: tool name, `pr create`, `pr merge` (or the `mr` form) and `--confirm` without variables, substitutions, globs or braces |
| `<path>: ... only the developer changes the autonomy level, from the terminal: ! aidlc-run autonomy set ...` | A native edit or a shell write of a level file (`memory-bank/intents/<id>/requirements.md` or `memory-bank/autonomy.yaml`) that changes the level | The developer runs `! aidlc-run autonomy set (--intent <id> \| --project) --level <level> --set-by <name>` from the main session, or edits the file outside the session |
| `git guard [hooks-config]` | An attempt to change `core.hooksPath` or to skip a hook | Use `aidlc-git hooks install` / `uninstall`; remove `--no-verify` |
| `git guard [unresolvable]: ... write the subcommand and the branch literally` | The subcommand, a branch operand or an option comes from an expansion, or a git command is inside an arithmetic construct | Write the git command literally on its own, outside `((`/`$((` and without variables in the subcommand or branch |
| `git hook [<name>]: <path> is missing; run "npm ci" ...` | The package is not built | Run `npm ci` (the root `prepare` script builds the package) or `aidlc-git hooks uninstall` |
| `memory-bank/git.yaml is invalid: ...` from the guard or a hook | A key of the configuration is invalid | Fix the file; each error carries its JSON path ([Configuration](configuration.md)) |
| `hooks status` exits `3` | State `changed`, `missing` or `incomplete` | Read the printed problems; run `aidlc-git hooks install` again or restore the hook files |

## 7. Conflicts after integrate

`aidlc-git integrate` never resolves a conflict. When the merge of an isolated bolt branch into the topic branch conflicts, the
command runs `git merge --abort`, so the topic worktree is clean and on the pre-merge commit, prints the conflicting files and
the steps below and exits with code `6`; the bolt branch and its worktree are kept. Conflicts are resolved on the topic
branch after the bolt is complete; a bolt branch never receives a merge of the topic branch.

1. In the topic worktree run `git merge --no-ff --no-commit bolt/<bolt-id>`.
2. Resolve the files named in the output and stage them with `git add`.
3. Run `aidlc-git integrate --intent <intent-id> --bolt <bolt-id> --continue`; it commits the merge with the message and the
   trailers of a clean integration and removes the branch and the worktree (see [Git workflow](workflow.md), section 6.6).

Other refusals of `integrate` (exit code `3`) are not conflicts: an uncommitted change in the topic or bolt worktree (commit
or discard it), an active verify loop of the intent, or a branch without changes against the topic branch. If the command
stops after the merge, only the removal of the branch and worktree remains; run the same command again.

## 8. Related documents

- [Git workflow](workflow.md): lifecycle, branch names, providers, sync.
- [Command reference](cli.md): `hooks`, `integrate`, `publish`, `pr merge`.
- [Verification configuration](../verification/configuration.md): wiring of `aidlc-hook` and the hook rules of the verified loop.
