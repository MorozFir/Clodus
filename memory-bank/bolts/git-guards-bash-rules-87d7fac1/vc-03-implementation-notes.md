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
