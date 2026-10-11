---
stage: plan
bolt: git-guards-repo-hooks-87d7fac1
created: 2026-10-11T01:30:00Z
---

# Plan - git-guards

## Objective

Deliver FR-17: tracked POSIX `sh` hooks `commit-msg`, `pre-commit` and `pre-push` in `integrations/specsmd/githooks/` that
call `aidlc-hook git-hook <name>` and apply the rules of FR-4, FR-15 and FR-16 to developers, and
`aidlc-git hooks install|uninstall|status` that manage `core.hooksPath` explicitly. The bolt also plans the deferred
finding f-462c435791aa of bolt `git-guards-bash-rules-87d7fac1`: the Bash guard denies changes of `core.hooksPath` and
other ways to switch the hooks off, and `hooks status` reports a changed or missing installation. It also carries the
backstop duties that the Bash guard findings handed over to the hooks (protected-branch and commit-msg checks).
Stories: `repository-git-hooks`, `install-git-hooks`.

## Criteria

The stories have no edge-case sections. The `#EC-n` entries below are derived from FR-17, FR-21, the finding
f-462c435791aa and the design decisions D1-D9; each is covered by the tests of the criterion it refines.

### repository-git-hooks

- `repository-git-hooks#AC-1`: **Given** `commit-msg` with an invalid message or a trailer, **When** I commit, **Then** the commit is refused with the rule
- `repository-git-hooks#AC-2`: **Given** `pre-commit` on `main` or `dev`, **When** I commit, **Then** refused
- `repository-git-hooks#AC-3`: **Given** `pre-push` with a protected target ref or a non-fast-forward update of a topic branch, **When** I push, **Then** refused
- `repository-git-hooks#AC-4`: **Given** a merge commit created by `aidlc-git integrate`, **When** hooks run, **Then** accepted
- `repository-git-hooks#EC-1`: `commit-msg` cleanup (FR-17 "cleanup mode git uses for a message file"): the mode follows `commit.cleanup` (`strip` removes comment lines and the scissors tail, `scissors` removes only the scissors tail, `whitespace` and `verbatim` remove nothing); when unset, a file that holds git's editor template line is validated as `strip`, any other file as `message`; the comment string is `core.commentString` / `core.commentChar`, or the character of the template line for `auto` -> a forbidden pattern on a line that git keeps is found, a line that git removes is ignored, the first remaining non-blank line is the subject
- `repository-git-hooks#EC-2`: `pre-commit` on a detached `HEAD` (rebase, bisect) -> accepted; on a branch whose name does not match FR-4 -> refused with the expected names; on a topic or work branch -> accepted
- `repository-git-hooks#EC-3`: `pre-push` input details: a protected remote ref is refused for update and for deletion, a tag ref is accepted, the deletion of a topic branch is accepted, a new branch (remote id all zeros) is accepted, a remote ref whose name does not match FR-4 is refused, a remote id that is not present locally is refused ("fetch first"), several lines are all checked and every problem is reported
- `repository-git-hooks#EC-4`: an invalid `memory-bank/git.yaml` -> the three hooks refuse (fail closed) and name the path of each error; without `git.yaml` the defaults apply
- `repository-git-hooks#EC-5`: configuration drives the result without code changes (FR-21): changing `commit.types`, `commit.scope`, `commit.body_required`, `commit.forbidden_patterns` or `protected_branches` in `git.yaml` changes the result of the hooks
- `repository-git-hooks#EC-6`: wrappers: each hook is a tracked executable file (mode 100755) with the shebang `#!/bin/sh`, passes its arguments and standard input to `aidlc-hook git-hook <name>`, returns its exit code, and refuses with a message (exit 1) when the built `aidlc-hook` is missing (D3)
- `repository-git-hooks#EC-7`: `aidlc-hook git-hook` usage: an unknown hook name or a missing message-file argument -> exit 2 with usage on stderr; a message file that cannot be read -> refused (exit 1); output is one line per problem on stderr in the form `git hook [<rule>]: <text>` with the rule ids of the Bash guard (`protected-branch`, `branch-name`, `force-push`, `commit-message`)

### install-git-hooks

- `install-git-hooks#AC-1`: **Given** no `core.hooksPath`, **When** `hooks install` runs, **Then** `core.hooksPath` = `integrations/specsmd/githooks`
- `install-git-hooks#AC-2`: **Given** another `core.hooksPath` already set, **When** it runs, **Then** exit 3 naming it; nothing changed
- `install-git-hooks#AC-3`: **Given** `hooks uninstall`, **When** it runs, **Then** the setting is removed only if it points to our directory
- `install-git-hooks#AC-4`: **Given** a fresh clone, **When** nothing is run, **Then** no hook is active
- `install-git-hooks#EC-1`: `hooks install` is idempotent (second run exit 0, no change), writes `core.hooksPath` in the local scope (shared by the linked worktrees), records the marker `aidlc.hooksInstalled` (D6), refuses (exit 3) when `integrations/specsmd/githooks` or one of the three hook files is missing, and refuses outside a repository; a value given by the global or the worktree scope is also "another `core.hooksPath`"
- `install-git-hooks#EC-2`: `hooks uninstall` treats an absolute path or a value with a trailing slash that resolves to our directory as ours; a foreign value -> exit 3, nothing changed; unset -> exit 0 "nothing to uninstall"; a value of ours that comes from the global scope -> exit 3, not changed; it removes the marker with the setting
- `install-git-hooks#EC-3`: `hooks status` reports `state` and exit code: `installed` 0, `not-installed` 0 (nothing set, no marker), `foreign` 0 (another `core.hooksPath`, no marker), `changed` 3 (marker present, `core.hooksPath` points elsewhere, names the value), `missing` 3 (marker present, `core.hooksPath` unset), `incomplete` 3 (points to our directory but a hook file is missing or not executable, names the files); the JSON result carries `state`, `hooks_path`, `expected` and `problems`
- `install-git-hooks#EC-4`: Bash guard (f-462c435791aa), rule id `hooks-config`: `git config` forms that write `core.hooksPath` or the marker (`<key> <value>`, `--add`, `--replace-all`, `--unset`, `--unset-all`, `--rename-section` / `--remove-section` of `core`, `--edit`, `config set|unset|edit`, any scope option) and `git -c core.hooksPath=...`, `git --config-env core.hooksPath=...` are denied naming the rule; reads (`git config core.hooksPath`, `--get`, `--get-all`, `--list`, `--show-origin`) and other keys are allowed; the key is matched case-insensitively
- `install-git-hooks#EC-5`: Bash guard `hooks-config`: assignments `GIT_CONFIG_PARAMETERS`, `GIT_CONFIG_COUNT` / `GIT_CONFIG_KEY_<n>` naming `core.hooksPath` before a git command are denied; `git commit`, `merge`, `push`, `cherry-pick`, `revert` and `am` with `--no-verify` (also an abbreviation of at least `--no-v`), and `git commit -n` (also inside a short-option cluster before a value letter) are denied naming the rule (D5); `git push -n` (dry run) and `git commit -m "... -n ..."` stay allowed
- `install-git-hooks#EC-6`: `aidlc-git hooks` without a subcommand and unknown subcommands -> usage error (exit 2); calls of `aidlc-git hooks ...` themselves are not blocked by the Bash guard (the guard sees only the outer command)

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default) and `integrations/specsmd/githooks/*` (bolt override
  in `bolt.md`, reason in "Loop Overrides")
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `**/test-helpers.*`, `test/**`, `vitest.config.*`)
- `stub_files` (snapshot of `bolt.md` `verification.stub_files`):
  - `integrations/specsmd/src/hook/git-hook.ts` (new; exports `runGitHook`, raises `NotImplementedError`)
  - `integrations/specsmd/src/git/commands/hooks.ts` (new; exports `createHooksCommand`, subcommand `run` raises `NotImplementedError`)
  - `integrations/specsmd/src/git/cli.ts` (registration of `createHooksCommand()` only)
  - `integrations/specsmd/githooks/commit-msg`, `pre-commit`, `pre-push` (new, mode 100755, body `#!/bin/sh` + `exit 0`, the zero value)
- Files of the bolt:
  - production: `src/hook/git-hook.ts` (new; the three hook rules and the cleanup resolution), `src/bin/aidlc-hook.ts`
    (dispatch of the entry `git-hook` before the JSON hook protocol; `hook-cli.ts` stays unchanged), `src/git/commands/hooks.ts`
    (new), `src/git/cli.ts` (registration), `src/hook/git-rules.ts` (rule `hooks-config`; `EXPECTED_NAMES` and `loadConfig`
    exported for reuse by `git-hook.ts`; no change of existing behaviour), `githooks/commit-msg`, `githooks/pre-commit`,
    `githooks/pre-push`
  - tests (new): `src/hook/git-hook.test.ts` (rules, in process, temporary repositories), `src/hook/git-hook-wrappers.test.ts`
    (real wrappers against the built `dist`), `src/git/commands/hooks.test.ts` (install, uninstall, status),
    `src/hook/git-rules-hooks.test.ts` (rule `hooks-config`, `--no-verify`)
  - `src/bin/aidlc-git.ts` needs no change (the command tree lives in `src/git/cli.ts`)
- Public interfaces touched:
  - `runGitHook(name: string, args: readonly string[], io: GitHookIo): Promise<number>` in `src/hook/git-hook.ts`;
    `GitHookIo` = `{ cwd, env, stdin: () => Promise<string>, stderr: (text) => void }`; exit codes 0 accepted, 1 refused or error, 2 usage
  - CLI: `aidlc-hook git-hook <commit-msg|pre-commit|pre-push> [hook arguments]` (git passes the message file for `commit-msg`,
    remote name and url for `pre-push` plus ref lines on standard input)
  - CLI: `aidlc-git hooks install|uninstall|status [--json]`; `createHooksCommand(): CommandSpec` in `src/git/commands/hooks.ts`
  - `checkGit` gains the rule id `hooks-config` and the `--no-verify` check; its signature does not change
  - Tracked files `integrations/specsmd/githooks/{commit-msg,pre-commit,pre-push}` (executable POSIX `sh`)
  - git configuration keys `core.hooksPath` (managed) and `aidlc.hooksInstalled` (marker)

## Planned Traceability

Test names are fixed by the test author in `vc-02-test-plan.md`; the files and the topics are planned here.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `repository-git-hooks#AC-1` | `git-hook.test.ts` :: commit-msg refuses a non-conforming subject, unknown type, missing scope, attribution trailer; accepts a conforming message | in process; the wrapper path is covered by `#EC-6` |
| `repository-git-hooks#AC-2` | `git-hook.test.ts` :: pre-commit refuses `main` and `dev` (and a configured protected branch); `git-hook-wrappers.test.ts` :: a real `git commit` on `main` fails | |
| `repository-git-hooks#AC-3` | `git-hook.test.ts` :: pre-push refuses a protected remote ref and a non-fast-forward topic update; accepts a fast-forward; `git-hook-wrappers.test.ts` :: a real `git push` to `main` fails | |
| `repository-git-hooks#AC-4` | `git-hook.test.ts` :: generated `merge(<intent>): integrate bolt <id>` / `integrate stage <id>` messages are accepted; `git-hook-wrappers.test.ts` :: `aidlc-git integrate` in a temporary repository with the hooks active succeeds | falls back to the generated message plus a real `git merge --no-ff -F` if the integrate fixture is not reusable |
| `repository-git-hooks#EC-1` | `git-hook.test.ts` :: cleanup resolution table (config values, template marker, comment string / char, scissors) | |
| `repository-git-hooks#EC-2` | `git-hook.test.ts` :: pre-commit detached HEAD, invalid branch name, topic and work branches | |
| `repository-git-hooks#EC-3` | `git-hook.test.ts` :: pre-push ref lines (delete, tag, new branch, invalid name, unknown object, several lines) | property-based over ref and id shapes |
| `repository-git-hooks#EC-4` | `git-hook.test.ts` :: invalid and missing `git.yaml` for all three hooks | |
| `repository-git-hooks#EC-5` | `git-hook.test.ts` :: the same input with two `git.yaml` variants gives different results | |
| `repository-git-hooks#EC-6` | `git-hook-wrappers.test.ts` :: mode, shebang, `sh -n`, argument and stdin forwarding, exit code, missing build | |
| `repository-git-hooks#EC-7` | `git-hook.test.ts` :: usage (exit 2), unreadable message file, message format of problems | |
| `install-git-hooks#AC-1` | `hooks.test.ts` :: install in a temporary repository | |
| `install-git-hooks#AC-2` | `hooks.test.ts` :: install with a local, a global and a worktree-scope value (global via `GIT_CONFIG_GLOBAL`) | |
| `install-git-hooks#AC-3` | `hooks.test.ts` :: uninstall of ours, of a foreign value, of an unset value | |
| `install-git-hooks#AC-4` | `hooks.test.ts` :: after `git init` / `git clone` of the temporary repository `core.hooksPath` is unset and `status` reports `not-installed`; `git-hook-wrappers.test.ts` :: with nothing installed a commit on `main` is not blocked | |
| `install-git-hooks#EC-1` | `hooks.test.ts` :: idempotence, scope, marker, missing hook files, outside a repository, global-scope value | |
| `install-git-hooks#EC-2` | `hooks.test.ts` :: absolute path and trailing slash, global-scope value of ours, marker removal | |
| `install-git-hooks#EC-3` | `hooks.test.ts` :: the six states with exit codes and the JSON fields | |
| `install-git-hooks#EC-4` | `git-rules-hooks.test.ts` :: denied and allowed `git config` / `git -c` / `--config-env` forms; `git-rules.test.ts` (existing) stays green | |
| `install-git-hooks#EC-5` | `git-rules-hooks.test.ts` :: environment assignments, `--no-verify`, `commit -n`, `push -n` | |
| `install-git-hooks#EC-6` | `hooks.test.ts` :: usage errors; `git-rules-hooks.test.ts` :: `aidlc-git hooks install` is allowed | |

## Properties

- `repository-git-hooks#AC-1`: For any message text and any `git.yaml`, the `commit-msg` hook SHALL accept the file exactly when `validateCommitMessage` with the resolved cleanup mode accepts its text (one rule implementation for the hook, the CLI and the Bash guard).
- `repository-git-hooks#AC-2`: For any branch name, `pre-commit` SHALL refuse exactly when the name is in `protected_branches` or `classifyBranchName` returns `invalid`.
- `repository-git-hooks#AC-3`: For any ref update line whose remote id is an ancestor of the local id, `pre-push` SHALL accept a topic or work ref; for any line whose remote id is not an ancestor, it SHALL refuse.
- `install-git-hooks#AC-2`: For any foreign `core.hooksPath` value, `hooks install` SHALL exit 3 and leave every git configuration scope byte-identical.
- `install-git-hooks#EC-4`: For any case variant of the key `core.hooksPath` and any value, a `git config` write form SHALL be denied and a read form SHALL be allowed.

## Security Surface

- Entry points: the message-file argument and the file content (`commit-msg`); ref names and object ids read from standard input
  and the remote name / url arguments (`pre-push`); `memory-bank/git.yaml` (rules); `git config` values `core.hooksPath`,
  `commit.cleanup`, `core.commentChar`, `core.commentString`; the command line of `aidlc-git hooks ...`; Bash command lines
  inspected by the rule `hooks-config`
- Trust boundaries: git hands the hooks data that a user or a remote chose (ref names, ids, the message); the wrappers and the
  hook run with the privileges of the developer; a role run reaches the repository configuration only through the Bash guard
- Sinks: `git config --local core.hooksPath` / marker writes and removals (`hooks install|uninstall`); `git merge-base
  --is-ancestor <remote-id> <local-id>` and `git cat-file -e <id>` spawned by the hook (ids are checked against
  `^[0-9a-f]{40}$|^[0-9a-f]{64}$` before they reach git, ref names never reach a command line); reads of the message file
  (size-limited like the Bash guard); the `sh` wrappers exec `node` with quoted arguments and no `eval`
- Residual by design: the hooks are skipped by `git commit --no-verify`, by a different `core.hooksPath` outside the Bash guard
  and by a clone that did not run `hooks install`; the Bash guard (D5) and `hooks status` reduce the first two, nothing implicit is installed (FR-17)

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profiles.ts.production_globs` | `integrations/specsmd/src/**/*.ts`, `integrations/specsmd/githooks/*` | The wrappers are production files outside `src/`; without the glob `aidlc-hook pre-tool-use` denies their writes in phase `implementing` |
| `stub_files` | six files listed under "Scope" | Interfaces and zero-value wrappers the tests compile against and execute at red |
| owned paths | `src/hook/git-rules.ts`, `src/hook/git-rules*.test.ts`, `src/git/cli.ts` added to `owned_paths` of `bolt.md` | Rule `hooks-config` (finding f-462c435791aa) lives in the Bash guard; the command is registered in the CLI tree |

`max_rounds` and the other loop settings keep the project defaults.

## Design Decisions

- D1 - Hook runtime: the wrappers derive the repository root from their own location (`dirname "$0"` plus `/../../..`), so they work in every
  linked worktree, and run `node "$root/integrations/specsmd/dist/bin/aidlc-hook.js" git-hook <name> "$@"`. `core.hooksPath`
  holds the relative path `integrations/specsmd/githooks`, resolved by git from the work tree root.
- D2 - Rules are not duplicated: `git-hook.ts` uses `loadGitConfig`, `validateCommitMessage`, `classifyBranchName` and the
  exported `loadConfig` / `EXPECTED_NAMES` of `git-rules.ts`. `hook-cli.ts` (the JSON protocol) stays unchanged; `bin/aidlc-hook.ts`
  routes `git-hook` to `runGitHook` before it reads standard input as JSON.
- D3 - Fail closed: when `dist/bin/aidlc-hook.js` does not exist the wrapper prints `run "npm ci" ...` style guidance and exits 1,
  unlike the protocol launcher, because an installed hook that silently accepts defeats FR-17. Installation is explicit, so a
  clone without a build never has the hooks active.
- D4 - FR-4 at the hooks: `pre-commit` applies `classifyBranchName` to the current branch and `pre-push` to every pushed head
  (deletions of non-protected heads and tags excepted), because branches can be created by tools the Bash guard does not see.
- D5 - Hook bypass in the Bash guard: besides `core.hooksPath` (the finding), `--no-verify` of the hook-running subcommands
  is denied; the explicit way to run without hooks is `aidlc-git hooks uninstall` by the developer.
- D6 - `hooks status` states: `install` records the marker `aidlc.hooksInstalled=integrations/specsmd/githooks` next to
  `core.hooksPath` so that `status` tells a removed or switched installation (`missing`, `changed`) from a repository that never
  installed the hooks (`not-installed`, `foreign`). The marker is informational only; the hooks never read it. Exit code 3 for
  `changed`, `missing` and `incomplete`, 0 otherwise.
- D7 - Non-fast-forward: `merge-base --is-ancestor <remote-id> <local-id>` per line; a remote id that is not present locally
  counts as non-fast-forward (the hook names "fetch first"), a force push through `+refspec` is therefore refused for every
  non-protected head. Protected heads are refused for any update or deletion.
- D8 - Cleanup resolution for `commit-msg` (EC-1): `message` for `whitespace` and `verbatim`, `strip` for `strip`, the scissors tail
  removed by the hook before validation for `scissors`; the existing `validateCommitMessage` options are not extended.
- D9 - Merge commits: `commit-msg` runs for merges; generated `merge(<intent>): ...` titles pass (`merge` is in the default
  `commit.types`), a default `Merge branch ...` message is refused as in the Bash guard (AC-4 is about the generated message).

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Constraints taken from the closed bolts:

- `git-guards-bash-rules-87d7fac1`: validator, guard and hook share `validateCommitMessage` and `classifyBranchName`; the hooks are the
  backstop for deferred Bash-guard findings (parsing hardening, branch-creation option abbreviations) - the repository hooks
  enforce the same rules for every command.
- `git-cli-delivery-87d7fac1`: generated merge titles pass `commit-msg` rules (FR-15 acceptance criterion); `integrate` creates the merge
  with `merge(<intent-id>): integrate bolt <bolt-id>` and a per-path body.
- Procedure pitfalls (gate): compare locked test ids with `npx vitest list --json` before `green`; dynamic test names break the stability
  step; a test that already passes at red cannot be planned (mark `manual` and add an unplanned regression test instead).
- Tests never run `aidlc-git hooks install` against this repository: they use temporary repositories with the isolated git
  environment of `gitTestEnv`, because the configuration is shared by every worktree of the checkout.
