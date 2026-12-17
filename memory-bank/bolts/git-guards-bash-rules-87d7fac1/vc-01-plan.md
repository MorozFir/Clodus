---
stage: plan
bolt: git-guards-bash-rules-87d7fac1
created: 2026-10-10T14:55:00Z
---

# Plan - git-guards

## Objective

Add the git rules of FR-16 to the `aidlc-hook pre-tool-use` Bash guard: protected `main` / `dev` (only a fast-forward
to the remote branch), branch names through `classifyBranchName`, force push, inline commit messages through
`validateCommitMessage`, human-only `aidlc-git publish --confirm`, raw `git push` and `gh pr create`; and extend
`validateCommitMessage` with the cleanup modes of `commit-message-cleanup-modes` (carries the deferred findings
f-82c8661c94c4, f-aa5af5a4e6de, f-1323d4ae8aa9, f-be76f508fd46, f-dfbb214484aa of `git-cli-foundation-87d7fac1`).
Stories: protected-branch-guard, branch-name-and-force-push-guard, commit-message-guard, human-only-publish-guard,
commit-message-cleanup-modes.

## Criteria

Stories have no edge-case sections, so `none` is recorded under each. Details that the criteria leave open are fixed
under "Design decisions" below and are covered by the tests of the criterion they refine.

### protected-branch-guard

- `protected-branch-guard#AC-1`: **Given** current branch `dev`, **When** `git commit`, `git merge x`, `git rebase`, `git reset`, `git push` is run through Bash, **Then** denied naming the rule
- `protected-branch-guard#AC-2`: **Given** current branch `dev`, **When** `git pull --ff-only` or `git merge --ff-only origin/dev` runs, **Then** allowed
- `protected-branch-guard#AC-3`: **Given** any branch, **When** `git push origin HEAD:main` or `git push origin dev`, **Then** denied
- `protected-branch-guard#AC-4`: **Given** `aidlc-git integrate ...`, **When** it runs, **Then** allowed (the guard sees only the outer command)
- Edge cases: `none`

### branch-name-and-force-push-guard

- `branch-name-and-force-push-guard#AC-1`: **Given** `git checkout -b`, `git switch -c`, `git branch <name>`, `git worktree add -b <name>` with a non-conforming name, **When** it runs, **Then** denied with the expected pattern
- `branch-name-and-force-push-guard#AC-2`: **Given** a conforming name, **When** it runs, **Then** allowed
- `branch-name-and-force-push-guard#AC-3`: **Given** `git push --force`, `-f`, `--force-with-lease` or `+refspec` to a topic or work branch, **When** it runs, **Then** denied
- Edge cases: `none`

### commit-message-guard

- `commit-message-guard#AC-1`: **Given** `git commit -m "fix stuff"`, **When** it runs, **Then** denied: not Conventional Commits
- `commit-message-guard#AC-2`: **Given** `git commit -m "docs(x): y" -m "Co-Authored-By: ..."`, **When** it runs, **Then** denied: attribution trailer
- `commit-message-guard#AC-3`: **Given** a heredoc or `-F <file>` message, **When** it runs, **Then** the message text or file is validated the same way; unreadable → denied
- `commit-message-guard#AC-4`: **Given** a valid message, **When** it runs, **Then** allowed
- Edge cases: `none`

### human-only-publish-guard

- `human-only-publish-guard#AC-1`: **Given** a role run, **When** any of these commands runs, **Then** denied
- `human-only-publish-guard#AC-2`: **Given** the main session, **When** any of these commands runs, **Then** denied with the message to ask the developer to run it (`! <command>`)
- `human-only-publish-guard#AC-3`: **Given** `aidlc-git publish` without `--confirm`, **When** it runs, **Then** allowed (no side effects)
- Edge cases: `none`

### commit-message-cleanup-modes

- `commit-message-cleanup-modes#AC-1`: **Given** `git commit -m` or `-F` checked by the Bash guard (cleanup mode `message`), **When** the message has body lines starting with `#`, **Then** they are part of the body: forbidden patterns apply to them and they satisfy `commit.body_required`
- `commit-message-cleanup-modes#AC-2`: **Given** a message file checked by the `commit-msg` hook with git cleanup mode `strip` (editor default), **When** comment lines `# ...` precede the subject or appear in the body, **Then** they are removed before validation, as git does; the first remaining non-blank line is the subject
- `commit-message-cleanup-modes#AC-3`: **Given** the scissors line `<comment-char> ------------------------ >8 ------------------------` with the configured `core.commentChar`, **When** the mode strips comments, **Then** text from the scissors line on is ignored; in mode `message` it is validated
- `commit-message-cleanup-modes#AC-4`: **Given** `commit.forbidden_patterns` containing a pattern anchored with `^` or `$`, **When** any message is validated, **Then** the pattern is applied per line (multiline flag), so a trailer on any body line is found
- `commit-message-cleanup-modes#AC-5`: **Given** `validateCommitMessage(text, config, { cleanup })`, **When** it is called without a mode, **Then** the default is `message` (the strictest: nothing is removed)
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default)
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `**/test-helpers.*`, `test/**`, `vitest.config.*`)
- `stub_files`: `integrations/specsmd/src/hook/git-rules.ts` (new; exports `checkGit`, raises `NotImplementedError`),
  `integrations/specsmd/src/git/rules/commit-message.ts` (only the signature `validateCommitMessage(text, config, options?)`
  and the exported types `CommitCleanup`, `CommitMessageOptions`; behaviour unchanged at red)
- Files of the bolt:
  - production: `src/hook/git-rules.ts` (new), `src/hook/bash-rules.ts` (wiring only), `src/git/rules/commit-message.ts`,
    `src/hook/pre-tool-use.ts` (wiring only; needs the ownership extension in decision D1 of the CP-A question)
  - tests: `src/hook/git-rules.test.ts` (new), `src/hook/bash-rules.test.ts` (wiring cases), `src/hook/pre-tool-use.test.ts`
    (git rules without an active bolt), `src/git/rules/commit-message-cleanup.test.ts` (new), and one existing test of
    `src/git/rules/commit-message-findings.test.ts` (scissors AC-3, see D2). The last three are outside `owned_paths`
    and need the extension of D1 and D2.
- Public interfaces touched:
  - `checkGit(command: string, ctx: GitContext): Promise<Decision>` in `src/hook/git-rules.ts`; `GitContext` = `{ root, cwd, caller }`
  - `checkBash(command, ctx)` of `bash-rules.ts`: calls `checkGit` after pass 1 and before pass 2; with no active bolt only the git rules run
  - `validateCommitMessage(text, config, options?: { cleanup?: "message" | "strip"; commentChar?: string })`; default `cleanup: "message"`, `commentChar: "#"`
  - rule ids in deny messages: `protected-branch`, `branch-name`, `force-push`, `commit-message`, `human-only`

## Design decisions

These refine the criteria where they leave a choice; the tests encode them. D1 and D2 need the coordinator.

- Rule ids. Every deny reason starts with `git guard [<rule-id>]:` and names the offending command part and the fix
  (the expected branch pattern, the validator problems, `! <command>`).
- Order inside one command: `protected-branch`, `branch-name`, `force-push`, `commit-message`, `human-only` (the more specific message wins; `git push` is
  denied by `human-only` at the latest).
- Recognised invocations: `git` / path to `git` as the first word, global options `-C <dir>`, `-c <k=v>` and `--no-pager`
  skipped; `gh` with global options skipped; `aidlc-git[.js|.ts]` directly or through `node`. Wrappers other than the
  single `bash -c` / `eval` level the parser unwraps (`xargs git`, `find -exec git`, `env git`) are not inspected (documented best effort;
  the repository hooks of bolt `git-guards-repo-hooks-87d7fac1` are the backstop).
- Current branch: effective cwd tracked through `cd` / `pushd` / `popd` as in `checkBash`, overridden by `git -C <dir>`;
  resolved by `git rev-parse --abbrev-ref HEAD` run with argv only and a timeout. Unknown cwd, `--git-dir` /
  `--work-tree` options, `GIT_DIR` / `GIT_WORK_TREE` assignments and any resolution failure other than "not a git
  repository" fail closed for the guarded subcommands. A detached HEAD is not a protected branch.
- Protected branch = `config.protected_branches` of `memory-bank/git.yaml` (`loadGitConfig(root)`); an invalid
  configuration fails closed for guarded subcommands with the configuration problems in the reason.
- On a protected branch denied: `commit`, `merge` (allowed only as `--ff-only <remote>/<current branch>`, plain
  `<remote>` being `config.remote`), `rebase`, `reset` (any mode), `cherry-pick`, `revert`, `am`, `push`,
  `pull` unless it has `--ff-only` and no `--rebase` / `-r` / `--no-ff` / `--squash`, and `branch -f|-d|-D|-m|-M|-c|-C`
  naming a protected branch (also off a protected branch). Allowed: `pull --ff-only [<remote> [<current branch>]]`.
- `push` to a protected ref from any branch: any refspec whose destination (after `+`, `<src>:`, `refs/heads/`) is
  a protected branch, `--delete` / `:<ref>` of one, `--all`, `--mirror`, and a bare `push` while on a protected branch.
- Branch creation checked: `checkout -b|-B|--orphan`, `switch -c|-C|--create|--force-create|--orphan`, `branch <name>
  [start]` (not with `-d|-D|-l|--list|-a|-r|-v|--show-current|--contains|--merged|--no-merged`), `branch -m|-M|-c|-C [old] new`
  (the new name), `worktree add -b|-B <name>` and `worktree add <path>` without `-b` (git names the branch after the
  path basename). Names are classified with `classifyBranchName`; kinds `invalid` and `protected` are denied (the reason
  carries the classifier problems and the expected patterns of FR-4); `topic`, `work`, `release`, `hotfix` are allowed.
- Force push: `--force`, `-f` (also inside short-option clusters such as `-fu`), `--force-with-lease[=...]`,
  `--force-if-includes`, and a `+`-prefixed refspec, with a non-protected destination (a protected destination is
  reported by `protected-branch`).
- Commit messages: sources `-m <m>`, `-m<m>`, `--message=<m>`, `--message <m>`, short clusters ending in `m`
  (`-am`), `-F <file>`, `-F<file>`, `--file=<file>`, `--file <file>`, `-F -` / `--file=-` with a heredoc as stdin, a
  message word of the form `"$(cat <<'EOF' ... EOF)"`, and `--trailer <t>` (appended as a paragraph). Several `-m`
  are joined with a blank line, as git does. The text is validated by `validateCommitMessage(text, config, { cleanup: "message" })`.
  A message that contains a command substitution or parameter expansion other than the recognised form, a `-F` file
  that cannot be read as a regular file of at most 1 MiB, and `-F -` without a heredoc are denied as not statically
  known. `-C` / `-c` (reuse), `--amend --no-edit` and a commit without a message option are allowed here (the
  `commit-msg` hook of the next bolt validates them).
- Human-only: `git push` (any form), `gh pr create`, `aidlc-git publish --confirm`. `aidlc-git publish` without
  `--confirm` and every other `aidlc-git` / `aidlc-gate` subcommand are not blocked (including `aidlc-git integrate`
  on a protected branch). Role run = `caller.agentId !== undefined`; its reason says a role run does not run the
  command; the main session reason says to ask the developer to run it as `! <command>`.
- `validateCommitMessage` modes: `message` removes nothing (scissors line and `#` lines are text; `#` body lines
  count as body and are matched by forbidden patterns); `strip` removes lines starting with `commentChar` and
  everything from the scissors line `<commentChar> ------------------------ >8 ------------------------` on, then
  skips leading blank lines (the first remaining non-blank line is the subject). Forbidden patterns are compiled with
  the `m` flag and applied to the whole cleaned text (subject and body), so `^` and `$` match per line. Default mode
  `message`.
- D1 (ownership, coordinator): the Bash guard runs only when a verified bolt is active (`pre-tool-use.ts` returns
  allow without views, and `checkBash` too). FR-16 needs the git rules without a bolt. Plan: edit `pre-tool-use.ts`
  and `pre-tool-use.test.ts` (wiring and tests), add `commit-message-cleanup.test.ts` next to the validator.
- D2 (ownership, coordinator): the default mode `message` makes the scissors test of
  `commit-message-findings.test.ts` (`validate-commit-messages AC-3 the verbose diff below the scissors line ...`)
  fail; it must pass `{ cleanup: "strip" }`. Other existing tests are expected to keep passing (checked by the red gate run of the full suite).

## Planned Traceability

Test names are tentative; the test author fixes the ids in `vc-02-test-plan.md`.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `protected-branch-guard#AC-1` | `hook/git-rules.test.ts` :: protected branch denies commit, merge, rebase, reset, push (one test per command, rule id in reason) | real temporary repository on `dev`; also `main`, cherry-pick, revert, am, non-ff pull, `branch -f dev`, unknown cwd, invalid git.yaml |
| `protected-branch-guard#AC-2` | `hook/git-rules.test.ts` :: fast-forward forms allowed on a protected branch | `pull --ff-only`, `merge --ff-only origin/dev`; `merge --ff-only feature` and `pull --rebase` denied |
| `protected-branch-guard#AC-3` | `hook/git-rules.test.ts` :: push to a protected ref denied from any branch | `HEAD:main`, `dev`, `+x:main`, `refs/heads/main`, `--delete`, `--all`, `--mirror` |
| `protected-branch-guard#AC-4` | `hook/git-rules.test.ts` :: aidlc-git and aidlc-gate calls are not blocked | also through `node` and a path; `bash-rules.test.ts` :: wiring |
| `branch-name-and-force-push-guard#AC-1` | `hook/git-rules.test.ts` :: non-conforming names denied for the four creation forms | plus `branch -m`, `worktree add <path>`, `--orphan`; reason holds the expected pattern |
| `branch-name-and-force-push-guard#AC-2` | `hook/git-rules.test.ts` :: conforming names allowed | topic, work, release, hotfix; listing and deletion forms allowed |
| `branch-name-and-force-push-guard#AC-3` | `hook/git-rules.test.ts` :: force push forms denied | `--force`, `-f`, `-fu`, `--force-with-lease=x`, `+refspec`; rule id `force-push` |
| `commit-message-guard#AC-1` | `hook/git-rules.test.ts` :: non-conventional inline message denied | also unknown type, missing scope |
| `commit-message-guard#AC-2` | `hook/git-rules.test.ts` :: attribution trailer denied | second `-m`, `--trailer`, `-am` cluster, `--message=` |
| `commit-message-guard#AC-3` | `hook/git-rules.test.ts` :: heredoc and `-F` messages validated, unreadable denied | `$(cat <<'EOF')`, `-F -` with heredoc, file, missing file, directory, oversize, `-F -` without heredoc, unknown expansion |
| `commit-message-guard#AC-4` | `hook/git-rules.test.ts` :: valid message allowed | also `-C`, `--amend --no-edit`, no message option |
| `human-only-publish-guard#AC-1` | `hook/git-rules.test.ts` :: role run denied for push, gh pr create, aidlc-git publish --confirm | `agentId` set |
| `human-only-publish-guard#AC-2` | `hook/git-rules.test.ts` :: main session denied with the `! <command>` message | message contains the command |
| `human-only-publish-guard#AC-3` | `hook/git-rules.test.ts` :: aidlc-git publish without --confirm allowed | other `aidlc-git` subcommands allowed |
| `commit-message-cleanup-modes#AC-1` | `git/rules/commit-message-cleanup.test.ts` :: mode message keeps `#` body lines | forbidden pattern on `# ...` line; `body_required` satisfied; `bash-rules.test.ts` :: guard end to end |
| `commit-message-cleanup-modes#AC-2` | `git/rules/commit-message-cleanup.test.ts` :: mode strip removes comment lines | before the subject and in the body |
| `commit-message-cleanup-modes#AC-3` | `git/rules/commit-message-cleanup.test.ts` :: scissors line | `commentChar` `;`; strip ignores the tail, message validates it |
| `commit-message-cleanup-modes#AC-4` | `git/rules/commit-message-cleanup.test.ts` :: anchored forbidden patterns match per line | `^Co-Authored-By:`, `trailer$` on a body line |
| `commit-message-cleanup-modes#AC-5` | `git/rules/commit-message-cleanup.test.ts` :: default mode is message | property |

## Properties

- `commit-message-cleanup-modes#AC-4`: For any message and any forbidden pattern anchored with `^`, a line of the body that matches the pattern SHALL make the message fail, wherever the line stands.
- `commit-message-cleanup-modes#AC-5`: For any text and configuration, `validateCommitMessage(text, config)` SHALL equal `validateCommitMessage(text, config, { cleanup: "message" })`.
- `branch-name-and-force-push-guard#AC-2`: For any name that `classifyBranchName` does not classify `invalid` or `protected`, the guard SHALL allow its creation by every creation form, and for any `invalid` name SHALL deny it.

## Security Surface

- Entry points: the Bash `command` string and `cwd` of the hook input (written by the agent, untrusted); `memory-bank/git.yaml`.
- Trust boundaries: command text to parser to rules; the `-F` path read from disk (path chosen by the agent); the working
  directory handed to `git rev-parse`; the `forbidden_patterns` regular expressions from the project configuration.
- Sinks: `fs` read of the `-F` file (regular file, size cap, no blocking special files); a `git` child process (argv only,
  no shell, timeout, cwd checked to exist); regular expression execution on message text; deny reasons that echo parts of the command.
- Fail-closed paths to verify: unknown cwd, resolution errors, unreadable or non-static messages, invalid configuration.
- Known bypass classes accepted as best effort and documented: indirect invocation (`xargs git`, scripts, aliases,
  `git` from interpreters), shell variable indirection.

## Loop Overrides

none

## Prior Decisions

none (`memory-bank/standards/decision-index.md` does not exist).
