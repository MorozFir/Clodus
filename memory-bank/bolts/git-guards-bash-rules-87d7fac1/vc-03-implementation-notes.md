---
stage: implement
bolt: git-guards-bash-rules-87d7fac1
created: 2026-10-10T20:00:00Z
---

# Implementation Notes - git-guards

## Summary

The git rules of FR-16 are implemented in `checkGit` and wired into the Bash guard, which now also runs when no bolt is
active. `validateCommitMessage` got the cleanup modes `message` (default) and `strip`, `commentChar`, scissors handling
and forbidden patterns applied per line. The five locked test files pass; the full suite passes (two timing tests failed
once under load and passed when rerun alone).

## Files Changed

- [x] `integrations/specsmd/src/hook/git-rules.ts` - `checkGit` with the rules `protected-branch`, `branch-name`, `force-push`, `commit-message`, `human-only`, applied rule by rule over all invocations of the line; the stub error class is removed. Contains a small lexer of the raw command line (dynamic words, heredoc bodies, the `$(cat <<'EOF' ...)` form) because the parser reports neither.
- [x] `integrations/specsmd/src/hook/bash-rules.ts` - calls `checkGit` after pass 1 and before pass 2; with no views only `checkGit` runs. Non-git rules unchanged.
- [x] `integrations/specsmd/src/hook/pre-tool-use.ts` - the Bash guard runs also with no active bolt; write tools and other tools still return allow without a bolt.
- [x] `integrations/specsmd/src/git/rules/commit-message.ts` - cleanup modes, `commentChar`, scissors line for that character, `#` lines kept as body in mode `message`, forbidden patterns compiled with the `m` flag and applied to the cleaned text; the unused-parameter lint suppression is removed.

## Decisions

- **Current branch** is resolved with `git symbolic-ref --quiet HEAD` (argv only, 5 s timeout, locale forced to C, `GIT_DIR` / `GIT_WORK_TREE` removed from the environment). Exit 1 is a detached HEAD, "not a git repository" is no branch, anything else fails closed. It also works on an unborn branch, which `rev-parse --abbrev-ref` does not.
- **Dynamic message words**: a message word with `$` or a backtick is checked with the lexer, which tells single-quoted literal text from expansions; if the lexer cannot be matched to the parsed command, the word is treated as not static and denied.
- **Heredoc and file messages**: `-F -` takes the heredoc or here-string of the same command; a `-F` file must be a regular file of at most 1 MiB; an unquoted heredoc delimiter with `$` or a backtick in the body is denied as not static.
- **Rule order** is rule-major: all invocations are checked for `protected-branch` first, then `branch-name`, and so on.
- **Option parsing** accepts unique abbreviations of `--message`, `--file`, `--trailer` and short clusters (`-am`, `-fu`).

## Deviations

- The current branch is read with `symbolic-ref` instead of `rev-parse --abbrev-ref` (see Decisions).
- The lexer lives in `git-rules.ts` and no extra file was added.

## Conflicts Raised

- `c-a183dd0cd921`: the new test expecting `git status` to be allowed for the security role contradicted the existing read-only denial list; resolved by a human as test-wrong, tests relocked.
- Two existing fixture entries in `bash-rules.test.ts` (`git reset --soft HEAD~1` and `git checkout -b topic` on a protected branch) contradicted the new rules; the conflict commands for them did not register (usage error), the coordinator fixed the entries.

## Green Gate

- Last green report: not run by this phase
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

Indirect invocations (`xargs git`, `env git`, scripts, aliases) are not inspected; the repository hooks are the backstop. The tests `hook-spawn` (latency bound) and `oscillation` (timeout) are sensitive to machine load.

## Round 2

Only `integrations/specsmd/src/hook/git-rules.ts` changed; the locked repro tests are in `hook/git-rules-findings.test.ts`.

- **f-e30e1d21e294**: the denial for a protected name used as a new branch name now carries the expected branch-name patterns.
- **f-b2ac2f0d3443, f-09876f841042**: before the rules run, the invocations of the line are walked in order and the branch each git call sees is computed, applying `checkout`, `switch` and `branch -m/-M` of earlier commands (new branch from `-b`/`-c`, an existing local branch operand, detached HEAD). Branches are keyed by the absolute git directory, so a different working directory of the same repository is covered. A switch whose target cannot be resolved (remote-tracking name, `-`, unknown directory) makes the branch unknown, and guarded subcommands are then denied. The walk runs only when the line contains a switching command.
- **f-079dd65f82ae**: a `-F <file>` message is denied as not statically known when an earlier command of the line has a write redirect or is outside a list of harmless commands (read-only git subcommands, `echo`, `cat`, `cd`, `aidlc-gate`, ...).
- **f-facc0cdcde70**: heredoc bodies are bound to the lexer command that owns them, and a commit command is matched to its lexer command, so `-F -` takes its own body.
- **f-68823e7a891a**: `--trailer key=value` is normalised to `key: value` before validation.
- **f-8bb9d9209357**: a commit whose only sources are `--trailer` is checked against the forbidden patterns (the subject comes from the editor).
- **f-bf63893bc6d0**: `git rebase <upstream> <branch>` is denied when `<branch>` is protected, from any current branch (option values of `--onto`, `-s`, `-X`, `-x` are skipped).
- **f-1ded85b670c9**: `gh pr new` is treated like `gh pr create`.
- **f-c299f2cac7b2**: `--attr-source` is a git global option with a value and no longer hides the subcommand.

Results: full `npx vitest run` 115 files, 2420 tests passed; lint, typecheck and build pass. Not fixed by instruction: low findings and f-a1c8daff5bc9.

## Round 3

Only `integrations/specsmd/src/hook/git-rules.ts` changed; the locked tests are in `hook/git-rules-findings-r3.test.ts`.

- **f-c299f2cac7b2**: git global options are parsed from explicit tables: options that take a value (`-C`, `-c`, `--git-dir`, `--work-tree`, `--namespace`, `--super-prefix`, `--config-env`, `--attr-source`, `--shallow-file`), options without a value, and options whose value follows `=` (`--exec-path=`, `--list-cmds=` and the `=` forms of the value options). Any other option form, including `--exec-path` with a separate value, marks the call as unresolved; every such git call is denied with a reason that has no rule id, because the applicable rule is unknown while the subcommand is unknown. For `gh`, `pr create|new` is recognised at any positional position, so the value of an unknown option cannot hide it.
- **f-ba7a5817d4a5 / f-9788bbfaaa1d**: in the check for a `-F` file written earlier in the line, descriptor duplication and closing (`2>&1`, `>&2`) is not a file write. Earlier commands that can write the named file (write redirects, `cp`, `mv`, `tee`, `sed -i`, ...) are still denied.

Results: lint, typecheck and build pass; full `npx vitest run` passes except end-to-end scenario tests that time out under full-suite load and pass when run alone (10 files, 36 tests).
