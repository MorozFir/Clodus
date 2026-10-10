---
stage: test
bolt: git-guards-bash-rules-87d7fac1
created: 2026-10-10T16:00:00Z
---

# Test Plan - git-guards

## Summary

119 planned tests (each fails at red) in 4 files, 3 of them property tests, 0 manual criteria. 85 of the planned tests live
in `git-rules.test.ts` and run `checkGit` against real temporary repositories (current branch main, dev, topic or work;
bare local remote `origin`; `memory-bank/git.yaml` where the configuration matters). 21 tests in
`commit-message-cleanup.test.ts` cover the cleanup modes. 13 wiring cases in `bash-rules.test.ts` and
`pre-tool-use.test.ts` (7 and 6 of the planned count) cover `checkBash` and the Bash guard without an active bolt.
Unplanned regression tests (titles contain `regression:`) pass against the stubs because the behaviour already holds;
they are not listed under `criteria`. Stubs: `checkGit` raises the sentinel error `NotImplementedError`;
`validateCommitMessage` accepts the third parameter and ignores it.

## Tests

- `integrations/specsmd/src/hook/git-rules.test.ts` - protected branches, branch names, force push, commit messages, human-only publishing; protected-branch-guard AC-1..4, branch-name-and-force-push-guard AC-1..3, commit-message-guard AC-1..4, human-only-publish-guard AC-1..3; property test for branch-name-and-force-push-guard AC-2.
- `integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts` - modes `message` and `strip`, `commentChar`, scissors line, per-line anchored patterns, default mode; commit-message-cleanup-modes AC-1..5; two property tests.
- `integrations/specsmd/src/hook/bash-rules.test.ts` - wiring of the git rules in `checkBash` (also with an empty list of views); AC-1, AC-2, AC-4 and commit-message-cleanup-modes AC-1 end to end.
- `integrations/specsmd/src/hook/pre-tool-use.test.ts` - git rules apply without an active bolt; write tools unchanged.
- `integrations/specsmd/src/git/rules/commit-message-findings.test.ts` - the scissors tests of validate-commit-messages (AC-3, AC-6) now pass `{ cleanup: "strip" }`; titles unchanged; they still pass against the stub.

## Stubs

- `integrations/specsmd/src/hook/git-rules.ts` - `checkGit(command, ctx)` and the `GitContext` type; the body rejects with `NotImplementedError`.
- `integrations/specsmd/src/git/rules/commit-message.ts` - exported types `CommitCleanup`, `CommitMessageOptions` and the third optional parameter of `validateCommitMessage`; behaviour unchanged.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "protected-branch-guard#AC-1":
    tests:
      - "integrations/specsmd/src/hook/bash-rules.test.ts::git rules are reachable through checkBash (git-guards wiring) > protected-branch-guard AC-1 a commit on a protected branch is denied through checkBash"
      - "integrations/specsmd/src/hook/bash-rules.test.ts::git rules are reachable through checkBash (git-guards wiring) > protected-branch-guard AC-1 the git rules apply with an empty list of views"
      - "integrations/specsmd/src/hook/bash-rules.test.ts::git rules are reachable through checkBash (git-guards wiring) > protected-branch-guard AC-1 the existing read-only role allowlist still applies after the git rules"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 git commit on dev is denied naming the rule"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 git merge x on dev is denied naming the rule"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 git rebase on dev is denied naming the rule"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 git reset on dev is denied naming the rule"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 git push on dev is denied naming the rule"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 the same commands are denied on main"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 every reset mode, cherry-pick, revert and am are denied on dev"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 pull that is not a plain fast-forward is denied on dev"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 git options and a path to git do not hide the subcommand"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 changing a protected branch ref is denied also from a topic branch"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 the rule wins over the commit message rule in one command"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 read-only git commands and topic branch creation stay allowed on dev"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 commit, reset and merge on a topic branch are not protected-branch denials"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 a detached HEAD is not a protected branch"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 protected branches come from memory-bank/git.yaml"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 the branch of git -C and of cd decides, not the session directory"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 every simple command of a compound line is checked"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 an unknown directory fails closed for guarded subcommands"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 a directory outside any repository is not a protected branch"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: denied commands (protected-branch-guard AC-1) > protected-branch-guard AC-1 an invalid git.yaml denies guarded subcommands with the problems"
      - "integrations/specsmd/src/hook/git-rules.test.ts::order of the rules in one command > protected-branch-guard AC-1 the rules apply in the order protected-branch, branch-name, force-push, commit-message, human-only"
      - "integrations/specsmd/src/hook/pre-tool-use.test.ts::git rules without an active bolt (git-guards wiring) > protected-branch-guard AC-1 a commit on dev is denied in a repository without bolts"
      - "integrations/specsmd/src/hook/pre-tool-use.test.ts::git rules without an active bolt (git-guards wiring) > protected-branch-guard AC-1 the git rules also apply after the bolt is complete"
      - "integrations/specsmd/src/hook/pre-tool-use.test.ts::git rules without an active bolt (git-guards wiring) > protected-branch-guard AC-1 the git rules also apply with an active bolt"
  "protected-branch-guard#AC-2":
    tests:
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: fast-forward forms (protected-branch-guard AC-2) > protected-branch-guard AC-2 git pull --ff-only is allowed on dev"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: fast-forward forms (protected-branch-guard AC-2) > protected-branch-guard AC-2 git merge --ff-only origin/dev is allowed on dev"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: fast-forward forms (protected-branch-guard AC-2) > protected-branch-guard AC-2 the remote and branch operands of pull --ff-only are allowed"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: fast-forward forms (protected-branch-guard AC-2) > protected-branch-guard AC-2 the fast-forward to the remote branch is allowed on main too"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: fast-forward forms (protected-branch-guard AC-2) > protected-branch-guard AC-2 a fast-forward to anything but the remote branch is denied"
  "protected-branch-guard#AC-3":
    tests:
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: push to a protected ref (protected-branch-guard AC-3) > protected-branch-guard AC-3 git push origin HEAD:main from a topic branch is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: push to a protected ref (protected-branch-guard AC-3) > protected-branch-guard AC-3 git push origin dev from a topic branch is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: push to a protected ref (protected-branch-guard AC-3) > protected-branch-guard AC-3 every refspec form that targets a protected branch is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: push to a protected ref (protected-branch-guard AC-3) > protected-branch-guard AC-3 a bare push on a protected branch is denied by protected-branch"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: push to a protected ref (protected-branch-guard AC-3) > protected-branch-guard AC-3 a push to a topic ref is not a protected-branch denial"
  "protected-branch-guard#AC-4":
    tests:
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: aidlc tools (protected-branch-guard AC-4) > protected-branch-guard AC-4 aidlc-git integrate on dev is allowed"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: aidlc tools (protected-branch-guard AC-4) > protected-branch-guard AC-4 aidlc-git through node and through a path is allowed on dev"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: aidlc tools (protected-branch-guard AC-4) > protected-branch-guard AC-4 aidlc-gate commands are allowed on dev for the main session and for a role run"
      - "integrations/specsmd/src/hook/git-rules.test.ts::protected branch: aidlc tools (protected-branch-guard AC-4) > protected-branch-guard AC-4 aidlc-git integrate is allowed for a role run on dev"
  "branch-name-and-force-push-guard#AC-1":
    tests:
      - "integrations/specsmd/src/hook/git-rules.test.ts::branch names: non-conforming (branch-name-and-force-push-guard AC-1) > branch-name-and-force-push-guard AC-1 git checkout -b with a bad name is denied with the expected pattern"
      - "integrations/specsmd/src/hook/git-rules.test.ts::branch names: non-conforming (branch-name-and-force-push-guard AC-1) > branch-name-and-force-push-guard AC-1 git switch -c with a bad name is denied with the expected pattern"
      - "integrations/specsmd/src/hook/git-rules.test.ts::branch names: non-conforming (branch-name-and-force-push-guard AC-1) > branch-name-and-force-push-guard AC-1 git branch <name> with a bad name is denied with the expected pattern"
      - "integrations/specsmd/src/hook/git-rules.test.ts::branch names: non-conforming (branch-name-and-force-push-guard AC-1) > branch-name-and-force-push-guard AC-1 git worktree add -b with a bad name is denied with the expected pattern"
      - "integrations/specsmd/src/hook/git-rules.test.ts::branch names: non-conforming (branch-name-and-force-push-guard AC-1) > branch-name-and-force-push-guard AC-1 the other creation and rename forms are denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::branch names: non-conforming (branch-name-and-force-push-guard AC-1) > branch-name-and-force-push-guard AC-1 a work name with a wrong shape and a protected name are denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::branch names: non-conforming (branch-name-and-force-push-guard AC-1) > branch-name-and-force-push-guard AC-1 the branch name rule applies on a protected branch as well"
  "branch-name-and-force-push-guard#AC-2":
    tests:
      - "integrations/specsmd/src/hook/git-rules.test.ts::branch names: conforming (branch-name-and-force-push-guard AC-2) > branch-name-and-force-push-guard AC-2 conforming names are allowed by every creation form"
      - "integrations/specsmd/src/hook/git-rules.test.ts::branch names: conforming (branch-name-and-force-push-guard AC-2) > branch-name-and-force-push-guard AC-2 work branch names are allowed"
      - "integrations/specsmd/src/hook/git-rules.test.ts::branch names: conforming (branch-name-and-force-push-guard AC-2) > branch-name-and-force-push-guard AC-2 listing, deletion and switching to an existing branch are not creation"
      - "integrations/specsmd/src/hook/git-rules.test.ts::branch names: conforming (branch-name-and-force-push-guard AC-2) > branch-name-and-force-push-guard AC-2 property: every name that is not invalid or protected is allowed by every creation form and every invalid name is denied"
  "branch-name-and-force-push-guard#AC-3":
    tests:
      - "integrations/specsmd/src/hook/git-rules.test.ts::force push (branch-name-and-force-push-guard AC-3) > branch-name-and-force-push-guard AC-3 git push --force to a topic branch is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::force push (branch-name-and-force-push-guard AC-3) > branch-name-and-force-push-guard AC-3 git push -f to a topic branch is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::force push (branch-name-and-force-push-guard AC-3) > branch-name-and-force-push-guard AC-3 git push --force-with-lease to a topic branch is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::force push (branch-name-and-force-push-guard AC-3) > branch-name-and-force-push-guard AC-3 a plus refspec to a topic branch is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::force push (branch-name-and-force-push-guard AC-3) > branch-name-and-force-push-guard AC-3 clusters, option values, force-if-includes and bare pushes are denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::force push (branch-name-and-force-push-guard AC-3) > branch-name-and-force-push-guard AC-3 a force push to a work branch is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::force push (branch-name-and-force-push-guard AC-3) > branch-name-and-force-push-guard AC-3 a force push to a protected branch is reported as protected-branch"
      - "integrations/specsmd/src/hook/git-rules.test.ts::force push (branch-name-and-force-push-guard AC-3) > branch-name-and-force-push-guard AC-3 a push without force is not a force-push denial"
  "commit-message-guard#AC-1":
    tests:
      - "integrations/specsmd/src/hook/bash-rules.test.ts::git rules are reachable through checkBash (git-guards wiring) > commit-message-guard AC-1 a non-conventional message is denied through checkBash with and without views"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: convention (commit-message-guard AC-1) > commit-message-guard AC-1 git commit -m with a non-conventional message is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: convention (commit-message-guard AC-1) > commit-message-guard AC-1 an unknown type and a missing scope are denied naming the problem"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: convention (commit-message-guard AC-1) > commit-message-guard AC-1 every spelling of the message option is checked"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: convention (commit-message-guard AC-1) > commit-message-guard AC-1 commit.body_required from git.yaml is enforced and several -m are joined"
      - "integrations/specsmd/src/hook/pre-tool-use.test.ts::git rules without an active bolt (git-guards wiring) > commit-message-guard AC-1 a non-conventional message on a topic branch is denied without a bolt"
  "commit-message-guard#AC-2":
    tests:
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: attribution (commit-message-guard AC-2) > commit-message-guard AC-2 a Co-Authored-By trailer in a second -m is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: attribution (commit-message-guard AC-2) > commit-message-guard AC-2 a trailer given by --trailer is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: attribution (commit-message-guard AC-2) > commit-message-guard AC-2 attribution in other spellings of the option is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: attribution (commit-message-guard AC-2) > commit-message-guard AC-2 a pattern of git.yaml is applied to the message"
  "commit-message-guard#AC-3":
    tests:
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: heredoc and file (commit-message-guard AC-3) > commit-message-guard AC-3 a heredoc message with -F - is validated"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: heredoc and file (commit-message-guard AC-3) > commit-message-guard AC-3 a $(cat <<'EOF') message is validated"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: heredoc and file (commit-message-guard AC-3) > commit-message-guard AC-3 heredoc with the --file=- spelling is validated"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: heredoc and file (commit-message-guard AC-3) > commit-message-guard AC-3 a message file is validated like an inline message"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: heredoc and file (commit-message-guard AC-3) > commit-message-guard AC-3 an unreadable message file is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: heredoc and file (commit-message-guard AC-3) > commit-message-guard AC-3 a message that is not statically known is denied"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: heredoc and file (commit-message-guard AC-3) > commit-message-guard AC-3 a single-quoted dollar sign is literal text and is validated"
  "commit-message-guard#AC-4":
    tests:
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: valid (commit-message-guard AC-4) > commit-message-guard AC-4 git commit -m with a conventional message is allowed"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: valid (commit-message-guard AC-4) > commit-message-guard AC-4 messages with a body, a breaking marker and extra options are allowed"
      - "integrations/specsmd/src/hook/git-rules.test.ts::commit message: valid (commit-message-guard AC-4) > commit-message-guard AC-4 reuse, no-edit amend and a commit without a message option are left to the commit-msg hook"
  "human-only-publish-guard#AC-1":
    tests:
      - "integrations/specsmd/src/hook/bash-rules.test.ts::git rules are reachable through checkBash (git-guards wiring) > human-only-publish-guard AC-1 a role run cannot push through checkBash"
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: role run (human-only-publish-guard AC-1) > human-only-publish-guard AC-1 git push is denied for a role run"
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: role run (human-only-publish-guard AC-1) > human-only-publish-guard AC-1 gh pr create is denied for a role run"
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: role run (human-only-publish-guard AC-1) > human-only-publish-guard AC-1 aidlc-git publish --confirm is denied for a role run"
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: role run (human-only-publish-guard AC-1) > human-only-publish-guard AC-1 every form is denied for a worker and for a read-only role"
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: role run (human-only-publish-guard AC-1) > human-only-publish-guard AC-1 a publish command inside a compound line is denied"
      - "integrations/specsmd/src/hook/pre-tool-use.test.ts::git rules without an active bolt (git-guards wiring) > human-only-publish-guard AC-1 git push is denied for a role run without a bolt"
  "human-only-publish-guard#AC-2":
    tests:
      - "integrations/specsmd/src/hook/bash-rules.test.ts::git rules are reachable through checkBash (git-guards wiring) > human-only-publish-guard AC-2 the main session is told to run the command itself"
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: main session (human-only-publish-guard AC-2) > human-only-publish-guard AC-2 git push is denied with the message to ask the developer"
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: main session (human-only-publish-guard AC-2) > human-only-publish-guard AC-2 gh pr create is denied with the message to ask the developer"
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: main session (human-only-publish-guard AC-2) > human-only-publish-guard AC-2 aidlc-git publish --confirm is denied with the message to ask the developer"
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: main session (human-only-publish-guard AC-2) > human-only-publish-guard AC-2 every form is denied for the main session"
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: main session (human-only-publish-guard AC-2) > human-only-publish-guard AC-2 the denied part of a compound line is named in the message"
      - "integrations/specsmd/src/hook/pre-tool-use.test.ts::git rules without an active bolt (git-guards wiring) > human-only-publish-guard AC-2 git push is denied for the main session without a bolt"
  "human-only-publish-guard#AC-3":
    tests:
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: harmless commands (human-only-publish-guard AC-3) > human-only-publish-guard AC-3 aidlc-git publish without --confirm is allowed"
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: harmless commands (human-only-publish-guard AC-3) > human-only-publish-guard AC-3 publish without --confirm and other aidlc commands are allowed for both callers"
      - "integrations/specsmd/src/hook/git-rules.test.ts::human-only publishing: harmless commands (human-only-publish-guard AC-3) > human-only-publish-guard AC-3 commands that are not git, gh or aidlc-git are allowed"
  "commit-message-cleanup-modes#AC-1":
    tests:
      - "integrations/specsmd/src/hook/bash-rules.test.ts::git rules are reachable through checkBash (git-guards wiring) > commit-message-cleanup-modes AC-1 the guard keeps # body lines as body text end to end"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::mode message keeps comment lines (commit-message-cleanup-modes AC-1) > commit-message-cleanup-modes AC-1 a # body line satisfies commit.body_required in mode message"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::mode message keeps comment lines (commit-message-cleanup-modes AC-1) > commit-message-cleanup-modes AC-1 a body made of # lines only is a body in mode message"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::mode message keeps comment lines (commit-message-cleanup-modes AC-1) > commit-message-cleanup-modes AC-1 a forbidden pattern on a # body line fails and the line still counts as a body"
  "commit-message-cleanup-modes#AC-2":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::mode strip removes comment lines (commit-message-cleanup-modes AC-2) > commit-message-cleanup-modes AC-2 comment lines before the subject are removed and the first remaining line is the subject"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::mode strip removes comment lines (commit-message-cleanup-modes AC-2) > commit-message-cleanup-modes AC-2 blank lines left after the comments are skipped"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::mode strip removes comment lines (commit-message-cleanup-modes AC-2) > commit-message-cleanup-modes AC-2 comment lines in the body are removed before forbidden patterns apply"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::mode strip removes comment lines (commit-message-cleanup-modes AC-2) > commit-message-cleanup-modes AC-2 a body of comment lines only does not satisfy commit.body_required in mode strip"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::mode strip removes comment lines (commit-message-cleanup-modes AC-2) > commit-message-cleanup-modes AC-2 only lines that start with the comment character are removed"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::mode strip removes comment lines (commit-message-cleanup-modes AC-2) > commit-message-cleanup-modes AC-2 a configured commentChar replaces # for removal"
  "commit-message-cleanup-modes#AC-3":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::scissors line (commit-message-cleanup-modes AC-3) > commit-message-cleanup-modes AC-3 mode strip with commentChar ; ignores the scissors line built with that character"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::scissors line (commit-message-cleanup-modes AC-3) > commit-message-cleanup-modes AC-3 mode strip does not treat a # scissors line as scissors when commentChar is ;"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::scissors line (commit-message-cleanup-modes AC-3) > commit-message-cleanup-modes AC-3 mode message validates the text below the scissors line"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::scissors line (commit-message-cleanup-modes AC-3) > commit-message-cleanup-modes AC-3 mode message counts the scissors tail as body text"
  "commit-message-cleanup-modes#AC-4":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::anchored forbidden patterns apply per line (commit-message-cleanup-modes AC-4) > commit-message-cleanup-modes AC-4 a ^ pattern finds a trailer on any body line"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::anchored forbidden patterns apply per line (commit-message-cleanup-modes AC-4) > commit-message-cleanup-modes AC-4 a $ pattern finds the end of any line"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::anchored forbidden patterns apply per line (commit-message-cleanup-modes AC-4) > commit-message-cleanup-modes AC-4 a ^ pattern finds the subject line and a line in mode strip"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::anchored forbidden patterns apply per line (commit-message-cleanup-modes AC-4) > commit-message-cleanup-modes AC-4 property: a body line that matches a ^ pattern fails the message wherever it stands"
  "commit-message-cleanup-modes#AC-5":
    tests:
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::default mode (commit-message-cleanup-modes AC-5) > commit-message-cleanup-modes AC-5 without a mode nothing is removed: the scissors tail is validated"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::default mode (commit-message-cleanup-modes AC-5) > commit-message-cleanup-modes AC-5 without a mode a # body line satisfies commit.body_required"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::default mode (commit-message-cleanup-modes AC-5) > commit-message-cleanup-modes AC-5 an options object without cleanup uses the default mode"
      - "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::default mode (commit-message-cleanup-modes AC-5) > commit-message-cleanup-modes AC-5 property: the result without a mode equals the result of mode message"
properties:
  - { ref: "commit-message-cleanup-modes#AC-4", test: "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::anchored forbidden patterns apply per line (commit-message-cleanup-modes AC-4) > commit-message-cleanup-modes AC-4 property: a body line that matches a ^ pattern fails the message wherever it stands" }
  - { ref: "commit-message-cleanup-modes#AC-5", test: "integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::default mode (commit-message-cleanup-modes AC-5) > commit-message-cleanup-modes AC-5 property: the result without a mode equals the result of mode message" }
  - { ref: "branch-name-and-force-push-guard#AC-2", test: "integrations/specsmd/src/hook/git-rules.test.ts::branch names: conforming (branch-name-and-force-push-guard AC-2) > branch-name-and-force-push-guard AC-2 property: every name that is not invalid or protected is allowed by every creation form and every invalid name is denied" }
  - { ref: "protected-branch-guard#AC-3", test: "integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: protected branch operands and push (protected-branch-guard) > f-398fed092526 property: a push to a protected ref is denied from any current branch" }
extensions:
  "f-e30e1d21e294": { tests: ["integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: branch name reason (branch-name-and-force-push-guard AC-1) > f-e30e1d21e294 a protected name as a new branch name is denied with the expected pattern"], epoch: 3 }
  "f-b2ac2f0d3443": { tests: ["integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: branch switched earlier in the line (protected-branch-guard AC-1) > f-09876f841042 a commit after a switch to main in the same line is not allowed", "integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: branch switched earlier in the line (protected-branch-guard AC-1) > f-b2ac2f0d3443 a merge after a checkout of dev in the same line is not allowed"], epoch: 3 }
  "f-079dd65f82ae": { tests: ["integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: -F file and heredoc (commit-message-guard AC-3) > f-079dd65f82ae a message file written earlier in the same line is not read from the disk"], epoch: 3 }
  "f-facc0cdcde70": { tests: ["integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: -F file and heredoc (commit-message-guard AC-3) > f-facc0cdcde70 each -F - takes its own heredoc body"], epoch: 3 }
  "f-68823e7a891a": { tests: ["integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: trailers (commit-message-guard AC-2) > f-68823e7a891a a --trailer in the key=value form is validated like the Key: value form"], epoch: 3 }
  "f-8bb9d9209357": { tests: ["integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: trailers (commit-message-guard AC-2) > f-8bb9d9209357 a commit with only --trailer message sources goes through the message rule"], epoch: 3 }
  "f-bf63893bc6d0": { tests: ["integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: protected branch operands and push (protected-branch-guard) > f-bf63893bc6d0 git rebase <upstream> <protected> from another branch is denied"], epoch: 3 }
  "f-398fed092526": { tests: ["integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: protected branch operands and push (protected-branch-guard) > f-398fed092526 property: a push to a protected ref is denied from any current branch"], epoch: 3 }
  "f-1ded85b670c9": { tests: ["integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: publishing and global options (human-only-publish-guard AC-1) > f-1ded85b670c9 gh pr new is denied for a role run like gh pr create"], epoch: 3 }
  "f-c299f2cac7b2": { tests: ["integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: publishing and global options (human-only-publish-guard AC-1) > f-c299f2cac7b2 a global option with a value does not hide the subcommand", "integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: global options with a value (human-only-publish-guard AC-1) > f-c299f2cac7b2 --shallow-file with a value does not hide a force push to a protected ref", "integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: global options with a value (human-only-publish-guard AC-1) > f-c299f2cac7b2 --exec-path with a separate value does not hide a publish command", "integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: global options with a value (human-only-publish-guard AC-1) > f-c299f2cac7b2 an unknown global option form with a value is denied for a guarded invocation", "integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: global options with a value (human-only-publish-guard AC-1) > f-c299f2cac7b2 an unknown global option form does not let a bad commit message through"], epoch: 4 }
  "f-9788bbfaaa1d": { tests: ["integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: -F file after an unrelated earlier command (commit-message-guard AC-4) > f-9788bbfaaa1d a valid -F file after echo in the same line is allowed", "integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: -F file after an unrelated earlier command (commit-message-guard AC-4) > f-9788bbfaaa1d a valid -F file after ls; in the same line is allowed", "integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: -F file after an unrelated earlier command (commit-message-guard AC-4) > f-9788bbfaaa1d a valid -F file after a pipeline with 2>&1 is allowed", "integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: -F file after an unrelated earlier command (commit-message-guard AC-4) > f-9788bbfaaa1d descriptor duplication 2>&1 alone is not a file write", "integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: -F file after an unrelated earlier command (commit-message-guard AC-4) > f-9788bbfaaa1d an earlier write to the named file is still denied"], epoch: 4 }
```

## Properties

- `commit-message-cleanup-modes#AC-4`: For any message and any forbidden pattern anchored with `^`, a body line that matches the pattern SHALL make the message fail, wherever the line stands - `integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::anchored forbidden patterns apply per line (commit-message-cleanup-modes AC-4) > commit-message-cleanup-modes AC-4 property: a body line that matches a ^ pattern fails the message wherever it stands`; generator: filler lines of safe characters before and after the marker line, mode `message` or `strip`
- `commit-message-cleanup-modes#AC-5`: For any text and configuration, `validateCommitMessage(text, config)` SHALL equal the result with `{ cleanup: "message" }` - `integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::default mode (commit-message-cleanup-modes AC-5) > commit-message-cleanup-modes AC-5 property: the result without a mode equals the result of mode message`; generator: lines from a pool of body, `#` and `;` comment, scissors and trailer lines, optional trailing scissors tail, `body_required` on or off
- `branch-name-and-force-push-guard#AC-2`: For any name that `classifyBranchName` does not classify `invalid` or `protected`, every creation form SHALL be allowed, and an `invalid` name SHALL be denied - `integrations/specsmd/src/hook/git-rules.test.ts::branch names: conforming (branch-name-and-force-push-guard AC-2) > branch-name-and-force-push-guard AC-2 property: every name that is not invalid or protected is allowed by every creation form and every invalid name is denied`; generator: conforming topic, hotfix and work names plus arbitrary strings of the pattern `[A-Za-z][A-Za-z0-9._/-]{0,20}`

## Manual Criteria

none

## Extensions

- `f-e30e1d21e294` (epoch 3): Denial for a protected branch name omits the expected pattern - `integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: branch name reason (branch-name-and-force-push-guard AC-1) > f-e30e1d21e294 a protected name as a new branch name is denied with the expected pattern`
- `f-b2ac2f0d3443` (epoch 3): Branch switched earlier in the same line is not seen by the protected-branch rule - `integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: branch switched earlier in the line (protected-branch-guard AC-1) > f-b2ac2f0d3443 a merge after a checkout of dev in the same line is not allowed`
- `f-079dd65f82ae` (epoch 3): -F file is read before earlier commands of the same line write it - `integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: -F file and heredoc (commit-message-guard AC-3) > f-079dd65f82ae a message file written earlier in the same line is not read from the disk`
- `f-facc0cdcde70` (epoch 3): -F - takes the first unused heredoc with the same delimiter - `integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: -F file and heredoc (commit-message-guard AC-3) > f-facc0cdcde70 each -F - takes its own heredoc body`
- `f-68823e7a891a` (epoch 3): --trailer key=value form escapes the Co-Authored-By: pattern - `integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: trailers (commit-message-guard AC-2) > f-68823e7a891a a --trailer in the key=value form is validated like the Key: value form`
- `f-8bb9d9209357` (epoch 3): Commit with only --trailer sources skips the message rule - `integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: trailers (commit-message-guard AC-2) > f-8bb9d9209357 a commit with only --trailer message sources goes through the message rule`
- `f-bf63893bc6d0` (epoch 3): git rebase <upstream> <protected> from another branch is allowed - `integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: protected branch operands and push (protected-branch-guard) > f-bf63893bc6d0 git rebase <upstream> <protected> from another branch is denied`
- `f-398fed092526` (epoch 3): Push denial to a protected ref is checked only from feature/x and main - `integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: protected branch operands and push (protected-branch-guard) > f-398fed092526 property: a push to a protected ref is denied from any current branch` (not-reproduced: the test passes against the current code)
- `f-1ded85b670c9` (epoch 3): gh pr new (alias of gh pr create) is not human-only - `integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: publishing and global options (human-only-publish-guard AC-1) > f-1ded85b670c9 gh pr new is denied for a role run like gh pr create`
- `f-c299f2cac7b2` (epoch 3): git global option --attr-source <tree> hides the subcommand - `integrations/specsmd/src/hook/git-rules-findings.test.ts::findings: publishing and global options (human-only-publish-guard AC-1) > f-c299f2cac7b2 a global option with a value does not hide the subcommand`
- `f-c299f2cac7b2` (epoch 4): global options with a separate value (--shallow-file, --exec-path, unknown form) hide the subcommand - `integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: global options with a value (human-only-publish-guard AC-1) > f-c299f2cac7b2 --shallow-file with a value does not hide a force push to a protected ref`; `integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: global options with a value (human-only-publish-guard AC-1) > f-c299f2cac7b2 --exec-path with a separate value does not hide a publish command`; `integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: global options with a value (human-only-publish-guard AC-1) > f-c299f2cac7b2 an unknown global option form with a value is denied for a guarded invocation`; `integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: global options with a value (human-only-publish-guard AC-1) > f-c299f2cac7b2 an unknown global option form does not let a bad commit message through`
- `f-9788bbfaaa1d` (epoch 4, also covers the behaviour of f-ba7a5817d4a5): valid -F file after unrelated earlier commands and 2>&1 is denied - `integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: -F file after an unrelated earlier command (commit-message-guard AC-4) > f-9788bbfaaa1d a valid -F file after echo in the same line is allowed`; `integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: -F file after an unrelated earlier command (commit-message-guard AC-4) > f-9788bbfaaa1d a valid -F file after ls; in the same line is allowed`; `integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: -F file after an unrelated earlier command (commit-message-guard AC-4) > f-9788bbfaaa1d a valid -F file after a pipeline with 2>&1 is allowed`; `integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: -F file after an unrelated earlier command (commit-message-guard AC-4) > f-9788bbfaaa1d descriptor duplication 2>&1 alone is not a file write`; `integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: -F file after an unrelated earlier command (commit-message-guard AC-4) > f-9788bbfaaa1d an earlier write to the named file is still denied`

## Unplanned regression tests

These pass against the stubs because the behaviour holds today; they guard it after the implementation:

- `integrations/specsmd/src/hook/bash-rules.test.ts::git rules are reachable through checkBash (git-guards wiring) > protected-branch-guard AC-4 regression: aidlc-git and aidlc-gate calls are not blocked on a protected branch`
- `integrations/specsmd/src/hook/pre-tool-use.test.ts::git rules without an active bolt (git-guards wiring) > protected-branch-guard AC-4 regression: commands that are not git rules stay allowed without a bolt`
- `integrations/specsmd/src/hook/pre-tool-use.test.ts::git rules without an active bolt (git-guards wiring) > protected-branch-guard AC-4 regression: write tools stay allowed without a bolt on a protected branch`
- `integrations/specsmd/src/hook/pre-tool-use.test.ts::git rules without an active bolt (git-guards wiring) > protected-branch-guard AC-1 regression: a Bash call without a command string stays allowed`
- `integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::mode message keeps comment lines (commit-message-cleanup-modes AC-1) > commit-message-cleanup-modes AC-1 regression: a # line as the first line is the subject in mode message and fails the convention`
- `integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::mode message keeps comment lines (commit-message-cleanup-modes AC-1) > commit-message-cleanup-modes AC-1 regression: a forbidden pattern on a # body line fails in mode message`
- `integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::mode strip removes comment lines (commit-message-cleanup-modes AC-2) > commit-message-cleanup-modes AC-2 regression: with another commentChar the # lines are text`
- `integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::scissors line (commit-message-cleanup-modes AC-3) > commit-message-cleanup-modes AC-3 regression: mode strip ignores the text from the scissors line on`
- `integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::scissors line (commit-message-cleanup-modes AC-3) > commit-message-cleanup-modes AC-3 regression: mode strip with body_required does not take the scissors tail as a body`
- `integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::anchored forbidden patterns apply per line (commit-message-cleanup-modes AC-4) > commit-message-cleanup-modes AC-4 regression: an anchored pattern does not match in the middle of a line`
- `integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts::anchored forbidden patterns apply per line (commit-message-cleanup-modes AC-4) > commit-message-cleanup-modes AC-4 regression: unanchored patterns keep working`
