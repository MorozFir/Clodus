---
stage: test
bolt: bash-guard-hardening-parsing-ba4ddd98
created: 2026-10-11T13:59:35Z
---

# Test Plan - bash-guard-hardening

## Summary

56 planned tests (each fails at red for an assertion, not for a build error) in 6 new files under
`integrations/specsmd/src/hook/guard-hardening-*.test.ts`, 3 of them property tests (`fast-check`), and 0 stubs
(`stub_files` is empty: the tests call the existing exports `checkGit`, `runGitHook` and `createHooksCommand` through the
CLI runner). Every fix finding of the disposition table has at least one repro test whose name starts with the finding
id (static names); each repro has counterpart tests that must stay allowed, so a fix cannot be satisfied by denying
everything. The tests run `checkGit` against real temporary repositories with the local branches `main`, `dev` and
`feature/y`, a bare local remote `origin` and the isolated git environment; the merge editor template tests run
`runGitHook commit-msg` the way `git-hook.test.ts` does. Deny decisions are checked by the rule id of the
`git guard [<rule-id>]:` prefix; the new rule id `unresolvable` is asserted for the dynamic subcommand and the dynamic
branch operand of AC-2 and the generic prefix is asserted for the other unresolvable lines.

33 tests pass at red and are not part of the planned traceability: they are the allowed counterparts of the repro
tests, the regression test of f-462c435791aa, the tests of `hooks-mode.test.ts` and the edits of existing tests for
EC-15 (see "Unplanned regression tests"). Criteria whose tests all pass at red (`guard-parsing-deferred-findings#EC-15`,
`#EC-16`, `hook-mode-umask#AC-2`, `#EC-2`) and the two test-only criteria of the wrapper mode check (`hook-mode-umask#AC-1`,
`#EC-1`) are `manual` in the traceability with the reason.

Verification of `hook-mode-umask#AC-1` / `#EC-1` (checkout umask 002 with mode 0775 and umask 022):

- `sh -c 'umask 002 && npx vitest run integrations/specsmd/src/hook/git-hook-wrappers.test.ts'` -> 1 file, 9 of 9 tests passed.
- `sh -c 'umask 022 && npx vitest run integrations/specsmd/src/hook/git-hook-wrappers.test.ts'` -> 1 file, 9 of 9 tests passed.

## Tests

- `integrations/specsmd/src/hook/guard-hardening-forms.test.ts` - EC-10 help forms, EC-11 trailer keys, `--cleanup` modes and `core.commentChar`, EC-12 commands that write files before `-F`, EC-13 subshell `cd` and `GIT_DIR` in `localBranchExists`, EC-14 deny reason prefix; 15 planned tests.
- `integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts` - EC-1 abbreviated `git config` options (f-27375a093bcc), EC-2 renames of sections into `include`/`includeIf`, EC-3 `GIT_CONFIG_*` forms (literal, `export`, assignment-only, variable, `GIT_CONFIG_GLOBAL`/`SYSTEM`), EC-16 `--no-verify` with `-c core.hooksPath`; 6 planned tests.
- `integrations/specsmd/src/hook/guard-hardening-merge-template.test.ts` - EC-4 `commit-msg` with `commit.cleanup` unset and the merge editor template (comment lines and scissors tail stripped, files without template keep mode `message`) through `runGitHook`; 3 planned tests.
- `integrations/specsmd/src/hook/guard-hardening-options.test.ts` - EC-1 abbreviations of switch/checkout/branch/push options and the property that an unambiguous abbreviation decides like the full option; EC-5 rebase (`--root`, `--ont`, `--update-refs`); EC-6 switching forms (`checkout dev --`, `checkout dev <path>`, `symbolic-ref HEAD`, `gh pr checkout`); EC-7 `update-ref` and `fetch` into protected branches; 17 planned tests.
- `integrations/specsmd/src/hook/guard-hardening-order.test.ts` - EC-8 order of commands of `$(...)`/backticks (also the property over `A $(B)` lines) and EC-9 owner of a heredoc (redirect-only and assignment-only lines, a shorter earlier command, `-F -` without heredoc); 10 planned tests.
- `integrations/specsmd/src/hook/guard-hardening-unresolvable.test.ts` - AC-2 lines that cannot be resolved statically (dynamic subcommand, branch operand, message source, unknown global option, unterminated quote) and the property over expansions; 5 planned tests.
- `integrations/specsmd/src/git/commands/hooks-mode.test.ts` - `aidlc-git hooks status` judges the owner executable bit (hook-mode-umask EC-2, AC-2); all tests pass at red (unplanned).
- `integrations/specsmd/src/hook/git-hook-wrappers.test.ts` - edited: the mode assertion requires the owner executable bit and the git index mode 100755 instead of exact 0o755 (hook-mode-umask AC-1, EC-1; manual).
- `integrations/specsmd/src/hook/bash-rules.test.ts` - edited for EC-15: allowed case `git reset --soft HEAD~1` on a topic branch (f-0bdb62973b13) and the refusal of `touch notes.txt` by the read-only allowlist after the git rules (f-93bc4bbb23aa); both pass at red.
- `integrations/specsmd/src/hook/git-hook.test.ts` - edited for EC-15: the missing message-file test asserts the usage text on stderr (f-2896a1461918); passes at red.

## Stubs

None. `stub_files` is empty; the tests call the existing exports.

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "guard-parsing-deferred-findings#AC-1":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-10 help forms > f-97fdf426294c help requests of commit, merge, rebase and reset on a protected branch are allowed"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-10 help forms > f-97fdf426294c help requests of guarded subcommands are allowed"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-11 commit message parsing > f-18cea15b82fb --cleanup=strip validates the message without its comment lines"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-11 commit message parsing > f-18cea15b82fb a comment character set for a commit cannot hide the validated subject"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-11 commit message parsing > f-25fc39f375fa a trailer alias configured with -c is not validated as the alias"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-12 file-writing commands before a commit that reads -F > f-9530e78fcdd0 -F is not validated from disk when an earlier git command can write the file"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-12 file-writing commands before a commit that reads -F > f-9530e78fcdd0 a commit placed in the background reads a file that a later command writes"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-12 file-writing commands before a commit that reads -F > f-abbb76e2f424 gh commands that write a file are not harmless"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-12 file-writing commands before a commit that reads -F > f-abbb76e2f424 git log --output writing the message file is not harmless"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-13 directory tracking > f-d6f6a7a322bc the existence of a switch target is probed with GIT_DIR and GIT_WORK_TREE unset"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-13 directory tracking > f-ddacd51efa55 a cd in a subshell followed by a reset on a protected branch is denied"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-13 directory tracking > f-ddacd51efa55 a cd in a subshell, after a pipe or in the background does not move the checked repository"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-14 deny reason prefix > f-c1f0f7e8e6f9 a bare git --exec-path query is not denied"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-14 deny reason prefix > f-c1f0f7e8e6f9 an unresolved git call names a rule id in its deny reason"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-14 deny reason prefix > guard-parsing-deferred-findings EC-14 every deny reason of the git guard starts with git guard [<rule-id>]:"
      - "integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts::EC-1 abbreviated git config options > f-27375a093bcc abbreviated long options of git config that touch core.hooksPath are denied by the hooks-config rule"
      - "integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts::EC-2 git config section renames > f-124fcc11e120 renaming a section into include or includeIf in every spelling is denied by the hooks-config rule"
      - "integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts::EC-2 git config section renames > f-8f0912731756 a section holding a path cannot be renamed into include or includeIf.<condition>"
      - "integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts::EC-3 environment forms of command-scope configuration > f-67367c024222 a GIT_CONFIG_* key or value that is not statically known is denied by the hooks-config rule"
      - "integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts::EC-3 environment forms of command-scope configuration > f-67367c024222 command-scope configuration reaching core.hooksPath through include.path, a variable or an earlier export is denied by the hooks-config rule"
      - "integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts::EC-3 environment forms of command-scope configuration > f-f84eb06f57e3 include.path and includeIf.<condition>.path set through the GIT_CONFIG_* environment are denied by the hooks-config rule"
      - "integrations/specsmd/src/hook/guard-hardening-merge-template.test.ts::EC-4 commit-msg and the editor template of a merge > f-7bc97a60a695 commit-msg strips the comment lines of the merge editor template and finds no body"
      - "integrations/specsmd/src/hook/guard-hardening-merge-template.test.ts::EC-4 commit-msg and the editor template of a merge > f-89600ed36b46 without commit.cleanup a merge editor file is validated as strip"
      - "integrations/specsmd/src/hook/guard-hardening-merge-template.test.ts::EC-4 commit-msg and the editor template of a merge > f-89600ed36b46 without commit.cleanup a merge editor file loses its comment lines and the scissors tail"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-1 option abbreviations of switch, checkout and branch > f-72c23ea72acc an abbreviated creating option of switch or checkout with a protected name is denied by the branch-name rule"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-1 option abbreviations of switch, checkout and branch > f-72c23ea72acc an abbreviated delete, move, copy or force option of branch on a protected name is denied by the protected-branch rule"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-1 option abbreviations of switch, checkout and branch > guard-parsing-deferred-findings EC-1 abbreviated push options are treated like the full options"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-1 option abbreviations of switch, checkout and branch > guard-parsing-deferred-findings EC-1 an unknown or ambiguous option in front of a protected operand of switch, checkout or branch is denied by the guard"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-1 property: an unambiguous abbreviation decides like the full option > guard-parsing-deferred-findings EC-1 for any option of the parsed subcommands and any unambiguous abbreviation the decision equals the decision of the full spelling"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-5 git rebase operands and options > f-21b04d46b297 git rebase --root naming a protected branch is denied from a topic branch"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-5 git rebase operands and options > f-38d22e5e4d27 a rebase of a protected branch with --root before the branch or with an abbreviated --onto is denied"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-5 git rebase operands and options > f-38d22e5e4d27 an abbreviated --onto takes its value without shifting the operands"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-5 git rebase operands and options > f-dffeceb144e6 git rebase --update-refs from a topic branch is denied because it can move a protected branch"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-6 switching forms > f-02c875869789 gh pr checkout leaves the branch unknown so a later commit, merge, rebase or reset is denied"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-6 switching forms > f-02c875869789 symbolic-ref to a protected branch switches the branch for later commands and update-ref of it is denied"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-6 switching forms > f-1879739bdff9 checking out paths from another branch does not switch the branch"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-6 switching forms > f-3bab68838981 git checkout dev -- and git symbolic-ref HEAD switch the branch for later commands"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-6 switching forms > f-77ebc65259ac git checkout <branch> -- switches the branch for later commands"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-7 update-ref and fetch into protected branches > f-a7f228413c14 git update-ref of a protected branch is denied by the protected-branch rule"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-7 update-ref and fetch into protected branches > f-e96973c0eb0f git fetch into a protected local branch is denied by the protected-branch rule"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-7 update-ref and fetch into protected branches > f-e96973c0eb0f git fetch into the other protected branch is denied also when the current branch is protected"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-8 command substitution order > f-3c6e34028425 a branch switch inside $(...) of an earlier command is seen before the commit that follows"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-8 command substitution order > f-3c6e34028425 a message file written inside $(...) of an earlier or the same command is not read from the disk"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-8 command substitution order > f-5a69f494ce7f a checkout or a switch inside $(...) of the commit or merge itself counts as earlier"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-8 command substitution order > f-5a69f494ce7f a write inside $(...) of the commit that reads -F counts as earlier"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-8 command substitution order > guard-parsing-deferred-findings EC-8 for any line A $(B) where B changes the current branch the commands later in the line are judged on the branch after B"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-9 heredoc owner > f-86196c71ddde a redirect-only heredoc line is not the message of the commit that follows"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-9 heredoc owner > f-86196c71ddde the commit reads its own heredoc when a redirect-only heredoc line precedes it"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-9 heredoc owner > f-f2d32769c7db -F - is not matched to a shorter earlier command"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-9 heredoc owner > f-f2d32769c7db an assignment-only heredoc line is not the message of the commit that follows"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-9 heredoc owner > f-f2d32769c7db the commit reads its own heredoc when an earlier command is only a prefix of it"
  "guard-parsing-deferred-findings#AC-2":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-unresolvable.test.ts::AC-2 lines that cannot be resolved statically > guard-parsing-deferred-findings AC-2 a branch operand produced by a variable or a substitution is denied with the unresolvable rule"
      - "integrations/specsmd/src/hook/guard-hardening-unresolvable.test.ts::AC-2 lines that cannot be resolved statically > guard-parsing-deferred-findings AC-2 a message source produced by a variable, a substitution or standard input is denied by the guard"
      - "integrations/specsmd/src/hook/guard-hardening-unresolvable.test.ts::AC-2 lines that cannot be resolved statically > guard-parsing-deferred-findings AC-2 a subcommand produced by a variable or a substitution is denied with the unresolvable rule"
      - "integrations/specsmd/src/hook/guard-hardening-unresolvable.test.ts::AC-2 lines that cannot be resolved statically > guard-parsing-deferred-findings AC-2 an unknown global option and an unterminated quote in a git line are denied by the guard"
      - "integrations/specsmd/src/hook/guard-hardening-unresolvable.test.ts::AC-2 lines that cannot be resolved statically > guard-parsing-deferred-findings AC-2 for any git line whose subcommand, branch operand or message source is produced by an expansion the guard denies with a git guard reason"
  "guard-parsing-deferred-findings#EC-1":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts::EC-1 abbreviated git config options > f-27375a093bcc abbreviated long options of git config that touch core.hooksPath are denied by the hooks-config rule"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-1 option abbreviations of switch, checkout and branch > f-72c23ea72acc an abbreviated creating option of switch or checkout with a protected name is denied by the branch-name rule"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-1 option abbreviations of switch, checkout and branch > f-72c23ea72acc an abbreviated delete, move, copy or force option of branch on a protected name is denied by the protected-branch rule"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-1 option abbreviations of switch, checkout and branch > guard-parsing-deferred-findings EC-1 abbreviated push options are treated like the full options"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-1 option abbreviations of switch, checkout and branch > guard-parsing-deferred-findings EC-1 an unknown or ambiguous option in front of a protected operand of switch, checkout or branch is denied by the guard"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-1 property: an unambiguous abbreviation decides like the full option > guard-parsing-deferred-findings EC-1 for any option of the parsed subcommands and any unambiguous abbreviation the decision equals the decision of the full spelling"
  "guard-parsing-deferred-findings#EC-2":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts::EC-2 git config section renames > f-124fcc11e120 renaming a section into include or includeIf in every spelling is denied by the hooks-config rule"
      - "integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts::EC-2 git config section renames > f-8f0912731756 a section holding a path cannot be renamed into include or includeIf.<condition>"
  "guard-parsing-deferred-findings#EC-3":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts::EC-3 environment forms of command-scope configuration > f-67367c024222 a GIT_CONFIG_* key or value that is not statically known is denied by the hooks-config rule"
      - "integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts::EC-3 environment forms of command-scope configuration > f-67367c024222 command-scope configuration reaching core.hooksPath through include.path, a variable or an earlier export is denied by the hooks-config rule"
      - "integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts::EC-3 environment forms of command-scope configuration > f-f84eb06f57e3 include.path and includeIf.<condition>.path set through the GIT_CONFIG_* environment are denied by the hooks-config rule"
  "guard-parsing-deferred-findings#EC-4":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-merge-template.test.ts::EC-4 commit-msg and the editor template of a merge > f-7bc97a60a695 commit-msg strips the comment lines of the merge editor template and finds no body"
      - "integrations/specsmd/src/hook/guard-hardening-merge-template.test.ts::EC-4 commit-msg and the editor template of a merge > f-89600ed36b46 without commit.cleanup a merge editor file is validated as strip"
      - "integrations/specsmd/src/hook/guard-hardening-merge-template.test.ts::EC-4 commit-msg and the editor template of a merge > f-89600ed36b46 without commit.cleanup a merge editor file loses its comment lines and the scissors tail"
  "guard-parsing-deferred-findings#EC-5":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-5 git rebase operands and options > f-21b04d46b297 git rebase --root naming a protected branch is denied from a topic branch"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-5 git rebase operands and options > f-38d22e5e4d27 a rebase of a protected branch with --root before the branch or with an abbreviated --onto is denied"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-5 git rebase operands and options > f-38d22e5e4d27 an abbreviated --onto takes its value without shifting the operands"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-5 git rebase operands and options > f-dffeceb144e6 git rebase --update-refs from a topic branch is denied because it can move a protected branch"
  "guard-parsing-deferred-findings#EC-6":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-6 switching forms > f-02c875869789 gh pr checkout leaves the branch unknown so a later commit, merge, rebase or reset is denied"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-6 switching forms > f-02c875869789 symbolic-ref to a protected branch switches the branch for later commands and update-ref of it is denied"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-6 switching forms > f-1879739bdff9 checking out paths from another branch does not switch the branch"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-6 switching forms > f-3bab68838981 git checkout dev -- and git symbolic-ref HEAD switch the branch for later commands"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-6 switching forms > f-77ebc65259ac git checkout <branch> -- switches the branch for later commands"
  "guard-parsing-deferred-findings#EC-7":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-7 update-ref and fetch into protected branches > f-a7f228413c14 git update-ref of a protected branch is denied by the protected-branch rule"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-7 update-ref and fetch into protected branches > f-e96973c0eb0f git fetch into a protected local branch is denied by the protected-branch rule"
      - "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-7 update-ref and fetch into protected branches > f-e96973c0eb0f git fetch into the other protected branch is denied also when the current branch is protected"
  "guard-parsing-deferred-findings#EC-8":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-8 command substitution order > f-3c6e34028425 a branch switch inside $(...) of an earlier command is seen before the commit that follows"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-8 command substitution order > f-3c6e34028425 a message file written inside $(...) of an earlier or the same command is not read from the disk"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-8 command substitution order > f-5a69f494ce7f a checkout or a switch inside $(...) of the commit or merge itself counts as earlier"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-8 command substitution order > f-5a69f494ce7f a write inside $(...) of the commit that reads -F counts as earlier"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-8 command substitution order > guard-parsing-deferred-findings EC-8 for any line A $(B) where B changes the current branch the commands later in the line are judged on the branch after B"
  "guard-parsing-deferred-findings#EC-9":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-9 heredoc owner > f-86196c71ddde a redirect-only heredoc line is not the message of the commit that follows"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-9 heredoc owner > f-86196c71ddde the commit reads its own heredoc when a redirect-only heredoc line precedes it"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-9 heredoc owner > f-f2d32769c7db -F - is not matched to a shorter earlier command"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-9 heredoc owner > f-f2d32769c7db an assignment-only heredoc line is not the message of the commit that follows"
      - "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-9 heredoc owner > f-f2d32769c7db the commit reads its own heredoc when an earlier command is only a prefix of it"
  "guard-parsing-deferred-findings#EC-10":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-10 help forms > f-97fdf426294c help requests of commit, merge, rebase and reset on a protected branch are allowed"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-10 help forms > f-97fdf426294c help requests of guarded subcommands are allowed"
  "guard-parsing-deferred-findings#EC-11":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-11 commit message parsing > f-18cea15b82fb --cleanup=strip validates the message without its comment lines"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-11 commit message parsing > f-18cea15b82fb a comment character set for a commit cannot hide the validated subject"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-11 commit message parsing > f-25fc39f375fa a trailer alias configured with -c is not validated as the alias"
  "guard-parsing-deferred-findings#EC-12":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-12 file-writing commands before a commit that reads -F > f-9530e78fcdd0 -F is not validated from disk when an earlier git command can write the file"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-12 file-writing commands before a commit that reads -F > f-9530e78fcdd0 a commit placed in the background reads a file that a later command writes"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-12 file-writing commands before a commit that reads -F > f-abbb76e2f424 gh commands that write a file are not harmless"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-12 file-writing commands before a commit that reads -F > f-abbb76e2f424 git log --output writing the message file is not harmless"
  "guard-parsing-deferred-findings#EC-13":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-13 directory tracking > f-d6f6a7a322bc the existence of a switch target is probed with GIT_DIR and GIT_WORK_TREE unset"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-13 directory tracking > f-ddacd51efa55 a cd in a subshell followed by a reset on a protected branch is denied"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-13 directory tracking > f-ddacd51efa55 a cd in a subshell, after a pipe or in the background does not move the checked repository"
  "guard-parsing-deferred-findings#EC-14":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-14 deny reason prefix > f-c1f0f7e8e6f9 a bare git --exec-path query is not denied"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-14 deny reason prefix > f-c1f0f7e8e6f9 an unresolved git call names a rule id in its deny reason"
      - "integrations/specsmd/src/hook/guard-hardening-forms.test.ts::EC-14 deny reason prefix > guard-parsing-deferred-findings EC-14 every deny reason of the git guard starts with git guard [<rule-id>]:"
  "guard-parsing-deferred-findings#EC-15": { manual: "edits of existing tests (restore of `git reset --soft HEAD~1` as an allowed case in bash-rules.test.ts, the `touch notes.txt` assertion of the read-only allowlist test, the usage text in the missing message-file test of git-hook.test.ts) assert behaviour that already holds, so they cannot fail at red; they are listed as unplanned regression tests and are checked by the green run of those files" }
  "guard-parsing-deferred-findings#EC-16": { manual: "the `--no-verify` with `-c core.hooksPath` backstop already holds (rule hooks-config, bolt git-guards-repo-hooks), so its regression test cannot fail at red and is listed as an unplanned regression test; the other findings of the criterion (f-c08c4f51a6d3, f-54a9ad3a84f9, f-6a63b234e8d2, f-792316542899) are accepted without a code change and have no test; the rationale goes to vc-04-verification-report.md at the verification stage" }
  "hook-mode-umask#AC-1": { manual: "test-only change of the mode assertion in integrations/specsmd/src/hook/git-hook-wrappers.test.ts, so there is no production behaviour that can fail at red; verified by running the file under `umask 002` and `umask 022` (9 of 9 tests pass in both runs, output recorded in this file) and again at the verification stage" }
  "hook-mode-umask#AC-2": { manual: "`aidlc-git hooks status` already reports a hook without the executable bit as `incomplete` with exit 3 (`access(X_OK)`); the tests pass at red and are listed as unplanned regression tests" }
  "hook-mode-umask#EC-1": { manual: "same as hook-mode-umask#AC-1: the wrapper mode check requires the owner executable bit and the git index mode 100755 and rejects a non-executable file; checked by the umask 002 and 022 runs, there is no production behaviour to fail at red" }
  "hook-mode-umask#EC-2": { manual: "`hooks status` already judges a hook by the owner executable bit (a hook with only a group or other executable bit is `incomplete`, exit 3, named as `not executable`); the test `hooks-mode.test.ts` passes at red and is listed as an unplanned regression test" }
properties:
  - { ref: "guard-parsing-deferred-findings#EC-1", test: "integrations/specsmd/src/hook/guard-hardening-options.test.ts::EC-1 property: an unambiguous abbreviation decides like the full option > guard-parsing-deferred-findings EC-1 for any option of the parsed subcommands and any unambiguous abbreviation the decision equals the decision of the full spelling" }
  - { ref: "guard-parsing-deferred-findings#EC-8", test: "integrations/specsmd/src/hook/guard-hardening-order.test.ts::EC-8 command substitution order > guard-parsing-deferred-findings EC-8 for any line A $(B) where B changes the current branch the commands later in the line are judged on the branch after B" }
  - { ref: "guard-parsing-deferred-findings#AC-2", test: "integrations/specsmd/src/hook/guard-hardening-unresolvable.test.ts::AC-2 lines that cannot be resolved statically > guard-parsing-deferred-findings AC-2 for any git line whose subcommand, branch operand or message source is produced by an expansion the guard denies with a git guard reason" }
extensions:
  "f-14056386fa69":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-14056386fa69 a heredoc body with an apostrophe stays an allowed commit message"
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-14056386fa69 a heredoc body with a closing parenthesis and quotes stays an allowed commit message"
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-14056386fa69 a forbidden trailer in a heredoc body with an apostrophe is denied by the commit-message rule"
    epoch: 3
  "f-32db5d9f828e":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-32db5d9f828e a cd followed by a commit in a background list moves the commit to the new directory"
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-32db5d9f828e a cd to a topic branch repository before a background commit stays allowed"
    epoch: 3
  "f-d8ed68ef6cc8":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-d8ed68ef6cc8 a dynamic branch operand of rebase, branch or push is denied with a git guard reason"
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-d8ed68ef6cc8 the literal topic branch counterparts of rebase, branch and push stay allowed"
    epoch: 3
  "f-785358f1125f":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-785358f1125f a dynamic branch operand of branch -m and rebase with an upstream is denied with a git guard reason"
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-785358f1125f literal topic names for branch -m and rebase with an upstream stay allowed"
    epoch: 3
  "f-55aa048f53a0":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-55aa048f53a0 --cleanup=scissors with -m validates the text after a scissors line"
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-55aa048f53a0 --cleanup=scissors with the editor still cuts the message at the scissors line"
    epoch: 3
  "f-b7e5d72f49bb":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-b7e5d72f49bb --cleanup=strip with -m validates the text after a scissors line"
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-b7e5d72f49bb --cleanup=strip with -m still drops comment lines only and keeps a valid message allowed"
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-b7e5d72f49bb a scissors line in a message file read with -F is validated as a whole without the editor"
    epoch: 3
  "f-4623f4a55c9b":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-4623f4a55c9b git pull with a protected refspec destination is denied from a topic branch"
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-4623f4a55c9b git pull without a protected destination stays allowed on a topic branch"
    epoch: 3
  "f-63a279829456":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-63a279829456 git pull from the local repository into dev is denied like fetch"
    epoch: 3
  "f-07b9d07ec77c":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-07b9d07ec77c a git commit after a shift or a pattern text that looks like a heredoc is judged on the protected branch"
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-07b9d07ec77c a push after a shift that looks like a heredoc is not hidden from the guard"
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-07b9d07ec77c a commit message built by a real heredoc stays allowed on a topic branch"
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-07b9d07ec77c a shift without a hidden command on a topic branch stays allowed"
    epoch: 4
  "f-db956c5568fc":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-db956c5568fc a here-string in a multi-line substitution keeps the line parseable"
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-db956c5568fc a protected-branch commit after a here-string in a substitution is still denied by its rule"
    epoch: 4
  "f-1c334d8f774a":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-1c334d8f774a git branch with a dynamic start point or copy source stays allowed"
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-1c334d8f774a a dynamic name that is created, copied to, deleted or moved stays unresolvable"
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-1c334d8f774a a forced branch with a dynamic name is denied with a git guard reason"
    epoch: 4
  "f-6354f9f2b6c5":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-6354f9f2b6c5 an abbreviated --no-edit after -e decides like the full spelling"
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-6354f9f2b6c5 a valid message with an abbreviated --no-edit stays allowed"
    epoch: 4
  "f-0e0c10db2cad":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-0e0c10db2cad every accepted abbreviation of --no-edit after -e validates the whole message"
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-0e0c10db2cad -e without the negation still cuts the message at the scissors line"
    epoch: 4
  "f-cb13b5fcda39":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-cb13b5fcda39 a dynamic source of branch -m with a valid new name is denied as unresolvable"
      - "integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-cb13b5fcda39 a dynamic new name of branch -m is denied as unresolvable and a literal pair stays allowed"
    epoch: 4
  "f-2637582556d3":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-2637582556d3 a commit after a shift in an arithmetic command, loop header or $[ ] is judged on the protected branch"
      - "integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-2637582556d3 a push after a shift in an arithmetic command is not hidden from the guard"
    epoch: 5
  "f-a9d368c972d2":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-a9d368c972d2 a push after a shift in a bare arithmetic command, loop header or $[ ] is denied"
      - "integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-a9d368c972d2 real heredocs and shifts without a hidden command stay allowed"
    epoch: 5
  "f-ff0eb924e952":
    tests:
      - "integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-ff0eb924e952 a hash inside a parameter expansion does not hide the commands after it"
      - "integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-ff0eb924e952 a hash inside arithmetic text does not hide a command substitution"
      - "integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-ff0eb924e952 a push after a hash in a parameter expansion is not hidden from the guard"
      - "integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-ff0eb924e952 a real comment still hides its text and an expansion with a hash stays allowed"
      - "integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-ff0eb924e952 a comment after a closed expansion still hides its text"
    epoch: 5
```

## Properties

- `guard-parsing-deferred-findings#AC-2`: For any git line in which the subcommand, the branch operand of a switching subcommand or the message source of a commit is produced by a variable, a command substitution or a process substitution, the guard SHALL deny the line with a reason that starts with `git guard [` - `integrations/specsmd/src/hook/guard-hardening-unresolvable.test.ts`; generator: variable names `[A-Z][A-Z0-9_]{0,8}` and commands `date|whoami|echo x` in the forms `$V`, `${V}`, `"$V"`, `$(c)`, `"$(c)"`, backticks, placed in `git <x>`, `git <x> origin main`, `git checkout <x>`, `git switch <x>`, `git commit -m <x>`, `git commit -F <x>`.
- `guard-parsing-deferred-findings#EC-1`: For any long option of the parsed subcommands and any unambiguous abbreviation of it (at least 4 characters with the dashes), the decision for the abbreviated line SHALL equal the decision for the full spelling - `integrations/specsmd/src/hook/guard-hardening-options.test.ts`; generator: ten (subcommand, option) pairs (`switch --force-create`, `checkout --orphan`, `rebase --onto|--root`, `config --unset-all|--remove-section|--rename-section|--file|--type|--comment`) and an index into the list of unambiguous prefixes computed against the option list of the subcommand; the decision of the full spelling is asserted to be the expected rule id so the property cannot hold vacuously.
- `guard-parsing-deferred-findings#EC-8`: For any line `A $(B)` where B changes the current branch to a protected branch, the commands later in the line SHALL be judged on the branch after B (rule protected-branch) - `integrations/specsmd/src/hook/guard-hardening-order.test.ts`; generator: B in four switch/checkout commands, A in four forms (`echo "$(B)"`, `echo $(B)`, echo with backticks around B, `git status $(B)`), separators `; `, ` && `, newline, later command in commit, merge, soft reset, rebase.

## Manual Criteria

- `guard-parsing-deferred-findings#EC-15`: edits of existing tests (restore of `git reset --soft HEAD~1` as an allowed case in bash-rules.test.ts, the `touch notes.txt` assertion of the read-only allowlist test, the usage text in the missing message-file test of git-hook.test.ts) assert behaviour that already holds, so they cannot fail at red; they are listed as unplanned regression tests and are checked by the green run of those files; checked at the verification stage (CP-C) from the green run.
- `guard-parsing-deferred-findings#EC-16`: the `--no-verify` with `-c core.hooksPath` backstop already holds (rule hooks-config, bolt git-guards-repo-hooks), so its regression test cannot fail at red and is listed as an unplanned regression test; the other findings of the criterion (f-c08c4f51a6d3, f-54a9ad3a84f9, f-6a63b234e8d2, f-792316542899) are accepted without a code change and have no test; the rationale goes to vc-04-verification-report.md at the verification stage; checked at the verification stage (CP-C) from the green run.
- `hook-mode-umask#AC-1`: test-only change of the mode assertion in integrations/specsmd/src/hook/git-hook-wrappers.test.ts, so there is no production behaviour that can fail at red; verified by running the file under `umask 002` and `umask 022` (9 of 9 tests pass in both runs, output recorded in this file) and again at the verification stage; checked at the verification stage (CP-C) from the green run.
- `hook-mode-umask#AC-2`: `aidlc-git hooks status` already reports a hook without the executable bit as `incomplete` with exit 3 (`access(X_OK)`); the tests pass at red and are listed as unplanned regression tests; checked at the verification stage (CP-C) from the green run.
- `hook-mode-umask#EC-1`: same as hook-mode-umask#AC-1: the wrapper mode check requires the owner executable bit and the git index mode 100755 and rejects a non-executable file; checked by the umask 002 and 022 runs, there is no production behaviour to fail at red; checked at the verification stage (CP-C) from the green run.
- `hook-mode-umask#EC-2`: `hooks status` already judges a hook by the owner executable bit (a hook with only a group or other executable bit is `incomplete`, exit 3, named as `not executable`); the test `hooks-mode.test.ts` passes at red and is listed as an unplanned regression test; checked at the verification stage (CP-C) from the green run.

## Extensions

Tests added in the verify loop, one entry per load-bearing finding (round 1, lock epoch 3). Counterpart tests that stay allowed are listed with
their finding and pass at red.

- `f-14056386fa69` (epoch 3): heredoc body in a command substitution made the line unparsable
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-14056386fa69 a heredoc body with an apostrophe stays an allowed commit message`
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-14056386fa69 a heredoc body with a closing parenthesis and quotes stays an allowed commit message`
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-14056386fa69 a forbidden trailer in a heredoc body with an apostrophe is denied by the commit-message rule`
- `f-32db5d9f828e` (epoch 3): cd in a background list judged in the original directory
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-32db5d9f828e a cd followed by a commit in a background list moves the commit to the new directory`
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-32db5d9f828e a cd to a topic branch repository before a background commit stays allowed`
- `f-d8ed68ef6cc8` (epoch 3): dynamic branch operand of rebase, branch and push allowed
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-d8ed68ef6cc8 a dynamic branch operand of rebase, branch or push is denied with a git guard reason`
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-d8ed68ef6cc8 the literal topic branch counterparts of rebase, branch and push stay allowed`
- `f-785358f1125f` (epoch 3): dynamic branch operand of branch -m/-D/-f and rebase allowed
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-785358f1125f a dynamic branch operand of branch -m and rebase with an upstream is denied with a git guard reason`
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-785358f1125f literal topic names for branch -m and rebase with an upstream stay allowed`
- `f-55aa048f53a0` (epoch 3): scissors cleanup truncates a -m message without an editor
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-55aa048f53a0 --cleanup=scissors with -m validates the text after a scissors line`
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-55aa048f53a0 --cleanup=scissors with the editor still cuts the message at the scissors line`
- `f-b7e5d72f49bb` (epoch 3): scissors and strip cleanup hide text of a -m/-F message
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-b7e5d72f49bb --cleanup=strip with -m validates the text after a scissors line`
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-b7e5d72f49bb --cleanup=strip with -m still drops comment lines only and keeps a valid message allowed`
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-b7e5d72f49bb a scissors line in a message file read with -F is validated as a whole without the editor`
- `f-4623f4a55c9b` (epoch 3): git pull with a protected refspec destination allowed
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-4623f4a55c9b git pull with a protected refspec destination is denied from a topic branch`
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-4623f4a55c9b git pull without a protected destination stays allowed on a topic branch`
- `f-63a279829456` (epoch 3): git pull skips the fetch refspec guard
  - `integrations/specsmd/src/hook/guard-hardening-round1.test.ts::round 1 repro tests > f-63a279829456 git pull from the local repository into dev is denied like fetch`

## Unplanned regression tests

Tests that pass against the current code. They are not listed under `criteria`; they guard the allowed counterparts of the
repro tests (so a fix cannot deny everything), the backstop of f-462c435791aa and the edits of existing tests.

- `integrations/specsmd/src/git/commands/hooks-mode.test.ts`
  - `hooks status: executable bit > hook-mode-umask AC-2 status reports a hook without any executable bit as not executable`
  - `hooks status: executable bit > hook-mode-umask EC-2 status reports a hook with only a group or other executable bit as not executable`
  - `hooks status: executable bit > hook-mode-umask EC-2 status reports installed for hooks whose owner executable bit is set, with any group bits`
- `integrations/specsmd/src/hook/bash-rules.test.ts`
  - `git rules are reachable through checkBash (git-guards wiring) > protected-branch-guard AC-1 the existing read-only role allowlist still applies after the git rules`
- `integrations/specsmd/src/hook/git-hook.test.ts`
  - `aidlc-hook git-hook usage > exits 2 with usage on stderr when commit-msg gets no message file`
- `integrations/specsmd/src/hook/guard-hardening-forms.test.ts`
  - `EC-10 help forms > f-97fdf426294c the same subcommands without help stay denied and a -h message value is not a help request`
  - `EC-11 commit message parsing > f-18cea15b82fb --cleanup=whitespace, verbatim and default keep the comment lines of the message`
  - `EC-11 commit message parsing > f-25fc39f375fa trailers without a configured key mapping and mappings without trailers stay allowed`
  - `EC-12 file-writing commands before a commit that reads -F > f-9530e78fcdd0 harmless git commands before a commit that reads -F leave the valid file validated`
  - `EC-13 directory tracking > f-ddacd51efa55 a cd of the current shell or inside the subshell that holds the commit moves the checked repository`
- `integrations/specsmd/src/hook/guard-hardening-hooks-config.test.ts`
  - `EC-1 abbreviated git config options > f-27375a093bcc abbreviated long options of git config on unrelated keys and sections stay allowed`
  - `EC-16 hook bypass backstop > f-462c435791aa --no-verify together with -c core.hooksPath on commit is denied by the hooks-config rule`
  - `EC-2 git config section renames > f-8f0912731756 renaming away from core or aidlc stays denied and other renames stay allowed`
  - `EC-3 environment forms of command-scope configuration > f-67367c024222 unrelated GIT_CONFIG_* values stay allowed in every form`
- `integrations/specsmd/src/hook/guard-hardening-merge-template.test.ts`
  - `EC-4 commit-msg and the editor template of a merge > f-7bc97a60a695 commit-msg accepts a merge message whose body stands above the template`
  - `EC-4 commit-msg and the editor template of a merge > f-89600ed36b46 a file without any template line keeps its comment lines`
  - `EC-4 commit-msg and the editor template of a merge > f-89600ed36b46 an explicit commit.cleanup still decides over the merge editor template`
- `integrations/specsmd/src/hook/guard-hardening-options.test.ts`
  - `EC-1 option abbreviations of switch, checkout and branch > f-72c23ea72acc abbreviated delete and move options of branch on topic names stay allowed`
  - `EC-1 option abbreviations of switch, checkout and branch > f-72c23ea72acc an abbreviated creating option of switch or checkout with a topic name stays allowed`
  - `EC-5 git rebase operands and options > f-21b04d46b297 git rebase --root with a topic branch operand or without a branch operand stays allowed`
  - `EC-5 git rebase operands and options > f-dffeceb144e6 a rebase without --update-refs from a topic branch stays allowed`
  - `EC-5 git rebase operands and options > f-dffeceb144e6 naming dev or main as the rebased branch stays denied`
  - `EC-6 switching forms > f-02c875869789 gh commands that do not switch the branch leave later commits allowed`
  - `EC-6 switching forms > f-1879739bdff9 checking out a protected branch without paths still switches the branch`
  - `EC-6 switching forms > f-3bab68838981 git symbolic-ref to a topic branch or a read of HEAD does not make later commits protected`
  - `EC-6 switching forms > f-77ebc65259ac a path restore after -- does not switch the branch`
  - `EC-7 update-ref and fetch into protected branches > f-a7f228413c14 git update-ref of a topic branch, a tag or a remote-tracking ref stays allowed`
  - `EC-7 update-ref and fetch into protected branches > f-e96973c0eb0f git fetch without a protected destination stays allowed`
- `integrations/specsmd/src/hook/guard-hardening-order.test.ts`
  - `EC-8 command substitution order > f-3c6e34028425 a substitution that neither switches nor writes leaves the commit allowed`
  - `EC-9 heredoc owner > f-f2d32769c7db a commit with -F - and no heredoc of its own is denied even after a heredoc line`
  - `EC-9 heredoc owner > f-f2d32769c7db a commit with its own valid heredoc stays allowed`
- `integrations/specsmd/src/hook/guard-hardening-unresolvable.test.ts`
  - `AC-2 lines that cannot be resolved statically > guard-parsing-deferred-findings AC-2 a created branch name produced by a variable is denied by the guard`
  - `AC-2 lines that cannot be resolved statically > guard-parsing-deferred-findings AC-2 lines that resolve statically and lines without git stay allowed`

Tests added in verify round 2 (lock epoch 4). Counterparts that stay allowed pass at red; a pass at red is expected for them.

- `f-07b9d07ec77c` (epoch 4): heredoc detection inside arithmetic and parameter expansion hides later lines
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-07b9d07ec77c a git commit after a shift or a pattern text that looks like a heredoc is judged on the protected branch`
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-07b9d07ec77c a push after a shift that looks like a heredoc is not hidden from the guard`
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-07b9d07ec77c a commit message built by a real heredoc stays allowed on a topic branch`
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-07b9d07ec77c a shift without a hidden command on a topic branch stays allowed`
- `f-db956c5568fc` (epoch 4): second < of a here-string read as a heredoc
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-db956c5568fc a here-string in a multi-line substitution keeps the line parseable`
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-db956c5568fc a protected-branch commit after a here-string in a substitution is still denied by its rule`
- `f-1c334d8f774a` (epoch 4): dynamic start point or copy source of git branch denied as unresolvable
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-1c334d8f774a git branch with a dynamic start point or copy source stays allowed`
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-1c334d8f774a a dynamic name that is created, copied to, deleted or moved stays unresolvable`
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-1c334d8f774a a forced branch with a dynamic name is denied with a git guard reason`
- `f-6354f9f2b6c5` (epoch 4): abbreviated --no-edit does not reset the editor flag
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-6354f9f2b6c5 an abbreviated --no-edit after -e decides like the full spelling`
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-6354f9f2b6c5 a valid message with an abbreviated --no-edit stays allowed`
- `f-0e0c10db2cad` (epoch 4): abbreviated --no-edit leaves edit set, scissors cut applied
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-0e0c10db2cad every accepted abbreviation of --no-edit after -e validates the whole message`
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-0e0c10db2cad -e without the negation still cuts the message at the scissors line`
- `f-cb13b5fcda39` (epoch 4): branch -m case of the dynamic operand test satisfied by the branch-name rule
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-cb13b5fcda39 a dynamic source of branch -m with a valid new name is denied as unresolvable`
  - `integrations/specsmd/src/hook/guard-hardening-round2.test.ts::round 2 repro tests > f-cb13b5fcda39 a dynamic new name of branch -m is denied as unresolvable and a literal pair stays allowed`

Tests added in the extra fix round after round 3 (lock epoch 5). Counterparts that stay allowed pass at red; a pass at red is expected for them.

- `f-2637582556d3` (epoch 5): << inside (( )) arithmetic command read as a heredoc and hides lines
  - `integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-2637582556d3 a commit after a shift in an arithmetic command, loop header or $[ ] is judged on the protected branch`
  - `integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-2637582556d3 a push after a shift in an arithmetic command is not hidden from the guard`
- `f-a9d368c972d2` (epoch 5): << inside bare (( )), for (( )) or $[ ] arithmetic read as a heredoc and hides lines
  - `integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-a9d368c972d2 a push after a shift in a bare arithmetic command, loop header or $[ ] is denied`
  - `integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-a9d368c972d2 real heredocs and shifts without a hidden command stay allowed`
- `f-ff0eb924e952` (epoch 5): # inside ${ } or arithmetic text read as a comment and hides the rest of the line
  - `integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-ff0eb924e952 a hash inside a parameter expansion does not hide the commands after it`
  - `integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-ff0eb924e952 a hash inside arithmetic text does not hide a command substitution`
  - `integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-ff0eb924e952 a push after a hash in a parameter expansion is not hidden from the guard`
  - `integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-ff0eb924e952 a real comment still hides its text and an expansion with a hash stays allowed`
  - `integrations/specsmd/src/hook/guard-hardening-round3.test.ts::round 3 repro tests > f-ff0eb924e952 a comment after a closed expansion still hides its text`
