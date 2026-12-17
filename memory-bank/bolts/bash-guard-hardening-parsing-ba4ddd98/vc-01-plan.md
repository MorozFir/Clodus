---
stage: plan
bolt: bash-guard-hardening-parsing-ba4ddd98
created: 2026-10-11T13:20:00Z
---

# Plan - bash-guard-hardening

## Objective

Deliver FR-1 and FR-2 of intent `git-workflow-followups-ba4ddd98`: every finding deferred by bolts
`git-guards-bash-rules-87d7fac1` (follow-up "Bash guard parsing hardening", 27 findings) and
`git-guards-repo-hooks-87d7fac1` (10 findings) is fixed with a repro test, proved to be rejected by the repository hook
with a test, or accepted with a rationale; a git line that cannot be resolved statically is denied; the hook mode test
passes with any checkout umask and `aidlc-git hooks status` reports a hook without the executable bit.
Stories: `guard-parsing-deferred-findings`, `hook-mode-umask`.

## Criteria

The stories have no edge-case sections. The `#EC-n` entries are derived from FR-1, FR-2 and the deferred findings;
each refines the criterion named in its first words and is covered by the tests of that criterion.

### guard-parsing-deferred-findings

- `guard-parsing-deferred-findings#AC-1`: **Given** each finding deferred with follow-up "Bash guard parsing hardening" in memory-bank/bolts/git-guards-bash-rules-87d7fac1/verification/findings.json and the deferred findings of git-guards-repo-hooks-87d7fac1, **When** the bolt completes, **Then** the finding has a passing repro test of the fix, or a test proving the repository hook rejects the same operation, or an accepted disposition with rationale
- `guard-parsing-deferred-findings#AC-2`: **Given** a git command line whose subcommand, branch operand or message source cannot be resolved statically, **When** the guard checks it, **Then** it is denied with a git guard reason
- `guard-parsing-deferred-findings#EC-1` (AC-1, option abbreviations; f-72c23ea72acc, f-27375a093bcc, f-38d22e5e4d27): an unambiguous abbreviation of a long option of `switch`, `checkout`, `branch`, `rebase`, `config`, `commit`, `push` is treated like the full option by every rule that reads options (created branch names, `--onto`, `--root`, `--unset-all`, `--remove-section`, `--rename-section`, `--file`, `--type`, `--comment`) -> the same decision as for the full spelling; an ambiguous or unknown abbreviation of a guarded subcommand with a protected or unresolvable operand is denied
- `guard-parsing-deferred-findings#EC-2` (AC-1, config sections; f-124fcc11e120, f-8f0912731756): `git config --rename-section <old> <new>` and `--remove-section` where the new name is `include` or `includeIf.<condition>` (case-insensitive) -> denied with rule `hooks-config`; renaming away from `core`/`aidlc` stays denied; other renames stay allowed
- `guard-parsing-deferred-findings#EC-3` (AC-1, environment forms; f-f84eb06f57e3, f-67367c024222): command-scope configuration through `GIT_CONFIG_PARAMETERS`, `GIT_CONFIG_COUNT`/`GIT_CONFIG_KEY_<n>`/`GIT_CONFIG_VALUE_<n>`, `GIT_CONFIG_GLOBAL`, `GIT_CONFIG_SYSTEM`, whether written before the git word, in an earlier `export`/assignment-only command of the same line, or through a variable that is not statically known, that names `core.hooksPath`, `include.path` or `includeIf.<condition>.path` (or cannot be resolved) -> denied with rule `hooks-config`; unrelated `GIT_CONFIG_*` values stay allowed
- `guard-parsing-deferred-findings#EC-4` (AC-1, merge editor template; f-7bc97a60a695, f-89600ed36b46): `commit-msg` with `commit.cleanup` unset and a message file that holds the git merge editor template line ("Please enter a commit message to explain why this merge is necessary") is validated as `strip` (comment lines and the scissors tail removed) exactly as for the commit template; a file without any template line keeps mode `message`
- `guard-parsing-deferred-findings#EC-5` (AC-1, rebase; f-21b04d46b297, f-38d22e5e4d27, f-dffeceb144e6): `git rebase --root [--onto <x>] <branch>` takes the first operand as the branch; abbreviated `--onto`/`--root` shift no operand; `--update-refs` (or `-c rebase.updateRefs=true`) of a rebase run from a topic branch is denied with rule `protected-branch`; naming `dev` or `main` as the rebased branch is denied
- `guard-parsing-deferred-findings#EC-6` (AC-1, switching forms; f-3bab68838981, f-77ebc65259ac, f-1879739bdff9): `git checkout dev --` switches to `dev` (later commands are judged on `dev`); `git checkout dev <path>` restores the path and stays on the current branch; `git symbolic-ref HEAD refs/heads/<b>` switches to `<b>`; `gh pr checkout` leaves the branch unknown, so a later commit, merge, rebase or reset in the same line is denied (f-02c875869789)
- `guard-parsing-deferred-findings#EC-7` (AC-1, other ref writers; f-02c875869789, f-a7f228413c14, f-e96973c0eb0f): `git update-ref [-d] refs/heads/<protected>` and `git fetch <remote> [+]<src>:<protected>` / `git fetch <remote> <src>:refs/heads/<protected>` (also with `--update-head-ok`) are denied with rule `protected-branch`; the same commands for a topic branch and plain `git fetch` stay allowed
- `guard-parsing-deferred-findings#EC-8` (AC-1, execution order; f-3c6e34028425, f-5a69f494ce7f): commands of a command substitution `$(...)` or backticks are ordered before the command that contains them, so a `git switch` or a message-file write inside the substitution of an earlier or the same command is seen before the commit it precedes
- `guard-parsing-deferred-findings#EC-9` (AC-1, heredoc owner; f-86196c71ddde, f-f2d32769c7db): a heredoc of a command without words (bare `<<'EOF'`, assignment-only) is never attributed to the next command, and an earlier lexed command that is only a prefix of the commit is not its owner -> the commit message is read from the heredoc of the commit itself; a commit with `-F -` and no heredoc of its own is denied
- `guard-parsing-deferred-findings#EC-10` (AC-1, help forms; f-97fdf426294c): `git push --help`, `git --help push`, `git commit -h` and `git <sub> -h` print usage only -> allowed on a protected branch and not classified as push/commit
- `guard-parsing-deferred-findings#EC-11` (AC-1, commit message parsing; f-25fc39f375fa, f-18cea15b82fb): `-c trailer.<token>.key=<key>` (or `trailer.*.key` through `--config-env`) on a commit with `--trailer` is denied (the trailer key cannot be resolved); `--cleanup=<mode>` selects the validation mode (`strip`, `scissors`, `whitespace`, `verbatim`, `default`) and `-c core.commentChar`/`core.commentString` on a commit is denied
- `guard-parsing-deferred-findings#EC-12` (AC-1, file-writing commands; f-9530e78fcdd0, f-abbb76e2f424): `git log|show|diff --output=<file>` (also abbreviated `--out=`), `git grep -O<cmd>` and `gh ... -O <file>`/`--output` are classified as writing files, so a `-F <file>` commit after them is denied; harmless forms (`git log`, `git status`) are not
- `guard-parsing-deferred-findings#EC-13` (AC-1, directory tracking; f-ddacd51efa55, f-d6f6a7a322bc): a `cd` inside `( ... )`, `{ ...; }` after a pipe or in a background command does not change the directory used for later commands outside it; `localBranchExists` runs git with `GIT_DIR` and `GIT_WORK_TREE` unset like the other probes
- `guard-parsing-deferred-findings#EC-14` (AC-1, deny reasons; f-c1f0f7e8e6f9): every deny reason of the git guard, including the unknown-global-option reason, starts with `git guard [<rule-id>]:`
- `guard-parsing-deferred-findings#EC-15` (AC-1, test quality; f-0bdb62973b13, f-93bc4bbb23aa, f-2896a1461918): `git reset --soft HEAD~1` on a topic branch is allowed by a test; the read-only role allowlist test fails if `checkBash` skips the allowlist after `checkGit`; the missing message-file test asserts the usage text on stderr
- `guard-parsing-deferred-findings#EC-16` (AC-1, backstop and accepted; f-462c435791aa, f-c08c4f51a6d3, f-54a9ad3a84f9, f-6a63b234e8d2, f-792316542899): `--no-verify` together with `-c core.hooksPath=<dir>` on commit is denied (test proves the hooks-config rule); the remaining findings are accepted with the rationale of the disposition table (no code change)

### hook-mode-umask

- `hook-mode-umask#AC-1`: **Given** a checkout with umask 002, **When** src/hook/git-hook-wrappers.test.ts runs, **Then** it passes
- `hook-mode-umask#AC-2`: **Given** a hook file without the executable bit, **When** `aidlc-git hooks status` runs, **Then** it reports the hook as not executable
- `hook-mode-umask#EC-1` (AC-1): the wrapper mode check accepts every mode that git restores for a tracked executable (owner executable, group write bit either way) and rejects a non-executable file -> the test passes under umask 002 and 022 and still fails for mode 0644
- `hook-mode-umask#EC-2` (AC-2): `hooks status` for a hook whose owner executable bit is cleared while a group or other executable bit is set -> state `incomplete`, exit 3, the file named as "not executable"

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); the bolt changes only
  `integrations/specsmd/src/hook/**` and `integrations/specsmd/src/git/commands/hooks*.ts`
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `**/test-helpers.*`, `test/**`, `vitest.config.*`)
- `stub_files`: none (no new exported symbols are planned; new helper functions live inside the existing modules, and
  the new tests call the existing exports `checkBash`, `checkGit`, `runGitHook`, `createHooksCommand`)
- `owned_paths` (set in `bolt.md`): `integrations/specsmd/src/hook/**`, `integrations/specsmd/githooks/**`,
  `integrations/specsmd/src/git/commands/hooks*.ts`
- Public interfaces touched: `preToolUse` Bash decision (`checkGit`, `checkBash`) and its deny reasons; `aidlc-hook
  git-hook commit-msg` cleanup resolution; `aidlc-git hooks status` output; rule ids `protected-branch`,
  `hooks-config`, `commit-message`, `human-only`, `branch-name`, `force-push` and the new rule id `unresolvable`
  (documented in the documentation bolt of the intent)
- Out of scope (parallel bolts): `integrations/specsmd/src/gate/**`, `integrations/specsmd/src/git/worktree/**`

## Disposition Table of the Deferred Findings

Legend: **fix** = repro test then fix in the Bash guard or the hook; **hook** = test proving the repository hook rejects
the same operation; **accept** = no code change, rationale recorded in `vc-04-verification-report.md` and
`construction-log.md`. A fix whose repro test already passes at red is demonstrated by a regression test and is listed
as `proved` in the report.

| Finding | Source bolt | Theme | Disposition | Criterion |
|---------|-------------|-------|-------------|-----------|
| f-72c23ea72acc | bash-rules | option abbreviation (`switch --force-c`) | fix | EC-1 |
| f-27375a093bcc | repo-hooks | option abbreviations of `git config` | fix | EC-1 |
| f-38d22e5e4d27 | bash-rules | rebase `--root`, `--ont` | fix | EC-1, EC-5 |
| f-21b04d46b297 | bash-rules | rebase `--root` operand | fix | EC-5 |
| f-dffeceb144e6 | bash-rules | rebase `--update-refs` | fix | EC-5 |
| f-124fcc11e120 | repo-hooks | rename-section into include | fix | EC-2 |
| f-8f0912731756 | repo-hooks | rename-section into include | fix | EC-2 |
| f-f84eb06f57e3 | repo-hooks | `GIT_CONFIG_*` forms | fix | EC-3 |
| f-67367c024222 | repo-hooks | config through variable / export | fix | EC-3 |
| f-7bc97a60a695 | repo-hooks | merge editor template | fix | EC-4 |
| f-89600ed36b46 | repo-hooks | merge editor template | fix | EC-4 |
| f-3bab68838981 | bash-rules | `checkout dev --`, symbolic-ref | fix | EC-6 |
| f-77ebc65259ac | bash-rules | `checkout dev --` | fix | EC-6 |
| f-1879739bdff9 | bash-rules | `checkout dev <path>` | fix | EC-6 |
| f-02c875869789 | bash-rules | symbolic-ref, `gh pr checkout`, update-ref | fix | EC-6, EC-7 |
| f-a7f228413c14 | bash-rules | `update-ref` on a protected ref | fix | EC-7 |
| f-e96973c0eb0f | bash-rules | `fetch` into a protected ref | fix | EC-7 |
| f-3c6e34028425 | bash-rules | command substitution order | fix | EC-8 |
| f-5a69f494ce7f | bash-rules | command substitution order | fix | EC-8 |
| f-86196c71ddde | bash-rules | heredoc owner | fix | EC-9 |
| f-f2d32769c7db | bash-rules | heredoc owner | fix | EC-9 |
| f-97fdf426294c | bash-rules | help forms | fix | EC-10 |
| f-25fc39f375fa | bash-rules | trailer key mapping | fix (hook proves the message check) | EC-11 |
| f-18cea15b82fb | bash-rules | `--cleanup`, `core.commentChar` | fix (hook proves the message check) | EC-11 |
| f-9530e78fcdd0 | bash-rules | `--output`, `-O` writers | fix | EC-12 |
| f-abbb76e2f424 | bash-rules | `--output`, `gh` writers | fix | EC-12 |
| f-ddacd51efa55 | bash-rules | subshell `cd` | fix | EC-13 |
| f-d6f6a7a322bc | bash-rules | `GIT_DIR` in `localBranchExists` | fix | EC-13 |
| f-c1f0f7e8e6f9 | bash-rules | deny reason prefix | fix | EC-14 |
| f-0bdb62973b13 | bash-rules | deleted allowed case | fix (test) | EC-15 |
| f-93bc4bbb23aa | bash-rules | weak assertion | fix (test) | EC-15 |
| f-2896a1461918 | repo-hooks | weak assertion | fix (test) | EC-15 |
| f-462c435791aa | bash-rules | `--no-verify` + `core.hooksPath` | hook (rule `hooks-config` closed it in bolt git-guards-repo-hooks; regression test) | EC-16 |
| f-c08c4f51a6d3 | bash-rules | cwd outside a work tree | accept: the guard resolves the configuration and branches of the work tree of the session; outside any work tree there is no project to protect, and a repository with installed hooks still enforces them | EC-16 |
| f-54a9ad3a84f9 | bash-rules | `gh` positional false positive | accept: fails closed on an exotic option value, info severity | EC-16 |
| f-6a63b234e8d2 | repo-hooks | shared `core.hooksPath` scope | accept: documented in `docs/en/git/hooks.md` (local scope shared by linked worktrees, build prerequisite) and by design D1/D3 | EC-16 |
| f-792316542899 | repo-hooks | hook files editable by the session | accept: residual risk named in the security surface of the origin bolt; remote branch protection and `hooks status` are the mitigation | EC-16 |

## Planned Traceability

Test files are new (`integrations/specsmd/src/hook/guard-hardening-*.test.ts`, `integrations/specsmd/src/git/commands/hooks-mode.test.ts`) unless
a finding is about an existing test (`EC-15`). Test names are static strings of the form `<finding id> <behaviour>`.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `guard-parsing-deferred-findings#AC-1` | the union of the tests of EC-1..EC-16 | one test per finding at least; each fix finding has a repro test that fails at red; findings proved by an existing hook or rule are marked in the test plan |
| `guard-parsing-deferred-findings#AC-2` | `guard-hardening-unresolvable.test.ts` :: dynamic subcommand (`git $SUB`), dynamic branch operand (`git checkout $BRANCH`, `git switch "$(cmd)"`), dynamic message source (`commit -F $FILE`, `-F <(cmd)`, `-m "$M"`, `-F -` without heredoc), unknown global option, unterminated quote -> deny with `git guard [` prefix | |
| `guard-parsing-deferred-findings#EC-1` .. `#EC-14` | `guard-hardening-*.test.ts` | one describe block per EC, tests named by finding id |
| `guard-parsing-deferred-findings#EC-15` | edits of `git-rules.test.ts`, `bash-rules.test.ts`, `git-hook.test.ts` | already passing; unplanned regression tests, shown as `proved` |
| `guard-parsing-deferred-findings#EC-16` | `guard-hardening-hooks-config.test.ts` :: `--no-verify` with `-c core.hooksPath` | passes at red when the earlier fix covers it: unplanned regression test; accepted findings have no test |
| `hook-mode-umask#AC-1` | manual | test-only change of `git-hook-wrappers.test.ts`: no production behaviour to fail at red; verified by running the file under `umask 002` and `umask 022` (command output recorded in `vc-02-test-plan.md` and the report) |
| `hook-mode-umask#AC-2` | manual | `hooks.test.ts` EC-3 already passes (`hooks status` uses `access(X_OK)`); the owner-bit variant of `hook-mode-umask#EC-2` is an unplanned regression test in `hooks-mode.test.ts` |
| `hook-mode-umask#EC-1` | manual | same as `hook-mode-umask#AC-1` |
| `hook-mode-umask#EC-2` | `hooks-mode.test.ts` :: status reports a hook with only a group executable bit as not executable | planned when it fails at red, otherwise unplanned |

## Properties

- `guard-parsing-deferred-findings#AC-2`: For any git line in which the subcommand, the branch operand of a
  switching/branch-changing subcommand or the message source of a commit is produced by a variable, a command
  substitution or a process substitution, the guard SHALL deny the line with a reason that starts with `git guard [`.
- `guard-parsing-deferred-findings#EC-1`: For any long option `--name` of the parsed subcommands and any prefix of it
  that is unambiguous, the decision for the abbreviated line SHALL equal the decision for the full spelling.
- `guard-parsing-deferred-findings#EC-8`: For any line of the form `A $(B)` where B changes the current branch, the
  commands later in the line SHALL be judged on the branch after B.

## Security Surface

- Entry points: the Bash command string of `aidlc-hook pre-tool-use` (model-written, untrusted); the hook arguments
  and standard input of `aidlc-hook git-hook <name>` (message file path, ref update lines); `aidlc-git hooks` file
  system state.
- Trust boundaries: Bash text -> lexer/parser -> `checkGit`/`checkBash` decision; message file content -> `commit-msg`
  validation; git configuration and environment -> hook resolution (`commit.cleanup`, `core.commentChar`).
- Sinks: the allow/deny decision (a false allow lets a protected branch, a config or a trailer be changed), reads of the
  message file, `git` child processes run by the guard (`rev-parse`, `symbolic-ref`, `show-ref`) with a fixed
  argument list and a time limit.
- Residual: the Bash guard stays best effort against a deliberately obfuscated line; the repository hooks and remote
  branch protection are the backstops.

## Loop Overrides

none

## Domain Model (optional)

Not applicable.

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Constraints taken from the origin bolts: rule ids and deny
reason format `git guard [<rule-id>]: <text>`; the guard never executes the command text; configuration is read from
`memory-bank/git.yaml`; code comments EN then RU.
