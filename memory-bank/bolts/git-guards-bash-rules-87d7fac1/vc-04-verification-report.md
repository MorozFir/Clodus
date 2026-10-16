---
stage: report
bolt: git-guards-bash-rules-87d7fac1
created: 2026-10-10T19:20:00Z
---

# Verification Report - git-guards

## Summary

- **Bolt**: git-guards-bash-rules-87d7fac1
- **Base commit**: 84c3c003196e529ded6c4781fb4aa61b7f94fa82
- **Reviewed tree**: ca3940e13b4042b0c94622d276946caf3bab5298 (last passing green gate, round 2 attempt 1, lock epoch 4)
- **Rounds**: 3 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 10 FIXED, 1 REFUTED, 31 ACCEPTED (total 42; critical 0, high 0, medium 20, low 19, info 3)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 18 | 1 | fix | open-load-bearing |
| 2 | ok | ok | ok | 19 | 1 | escalate | no-progress |
| 3 | ok | ok | ok | 5 | 0 | done | clean |

Round 1 and round 2 ended in escalations (`decision-needed`, `no-progress`); the human decisions are recorded below and in the ledger. One extra round was granted after the `no-progress` escalation of round 2.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; mode planned | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass; changed-line coverage 0.8882 | `verification/gates/green-0-1.json` |
| red | 1 | 1 | 0 | pass; mode findings | `verification/gates/red-1-1.json` |
| red | 1 | 2 | 0 | pass; mode findings | `verification/gates/red-1-2.json` |
| green | 1 | 1 | 0 | pass; changed-line coverage 0.8894 | `verification/gates/green-1-1.json` |
| red | 2 | 1 | 0 | pass; mode findings | `verification/gates/red-2-1.json` |
| green | 2 | 1 | 0 | pass; changed-line coverage 0.8971 | `verification/gates/green-2-1.json` |

- Changed-line coverage of the last green gate: 0.8971 (threshold 0.8)
- Stability and mutation: as recorded by the gate; no flaky test reported (`gate_advisory` empty); mutation advisory, not run
- Existing e2e scenario tests time out under full-suite load in some local runs of the implementer and pass alone; the gate runs passed

## Findings by Status

### OPEN

None

### FIXED

- `f-079dd65f82ae` (medium): 
- `f-1ded85b670c9` (medium): 
- `f-68823e7a891a` (medium): 
- `f-8bb9d9209357` (medium): 
- `f-9788bbfaaa1d` (low): 
- `f-b2ac2f0d3443` (medium): 
- `f-bf63893bc6d0` (medium): 
- `f-c299f2cac7b2` (medium): 
- `f-e30e1d21e294` (low): 
- `f-facc0cdcde70` (medium): 

### REFUTED

- `f-a1c8daff5bc9` (medium): 

### ACCEPTED

- `f-02c875869789` (low, deferred): Branch changes by symbolic-ref, update-ref and gh pr checkout are not tracked
- `f-09876f841042` (medium, accepted): Branch switched earlier in the same line is not the 'current branch'
- `f-0bdb62973b13` (low, deferred): Existing allowed case `git reset --soft HEAD~1` removed after the test lock
- `f-1879739bdff9` (low, deferred): git checkout <tree-ish> <path> without -- is treated as a branch switch
- `f-18cea15b82fb` (low, deferred): Commit message validated without cleanup, git stores it after --cleanup=strip
- `f-21b04d46b297` (medium, deferred): git rebase --root <protected> takes the branch from the wrong operand
- `f-25fc39f375fa` (low, deferred): --trailer token aliases from git config (trailer.<token>.key) escape the pattern
- `f-38d22e5e4d27` (medium, deferred): rebase branch operand missed with --root or an abbreviated --onto
- `f-398fed092526` (medium, accepted): 'Given any branch' push denial is checked only from feature/x and main
- `f-3bab68838981` (medium, deferred): `git checkout <branch> --` and `git symbolic-ref HEAD` are not seen as branch switches
- `f-3c6e34028425` (medium, deferred): Commands inside $(...) are ordered after the line, so switch and write tracking miss them
- `f-462c435791aa` (low, deferred): Guard lets the model disable the repository hooks that back its deferred gaps
- `f-54a9ad3a84f9` (info, deferred): gh pr create detection at any position matches option values of other gh commands
- `f-5a69f494ce7f` (medium, deferred): Commands in a $(...) of a git command are checked after it, bash runs them first
- `f-72c23ea72acc` (low, deferred): Branch creation options are matched exactly, git accepts abbreviations
- `f-77ebc65259ac` (medium, deferred): git checkout <branch> -- is treated as a path restore, not a switch
- `f-86196c71ddde` (medium, deferred): A redirect-only heredoc line shares the owner index of the next commit
- `f-93bc4bbb23aa` (low, deferred): 'Allowlist still applies' test only asserts an allow
- `f-9530e78fcdd0` (medium, deferred): -F write check treats git log/show/diff --output and gh downloads as harmless
- `f-97fdf426294c` (low, deferred): Help invocations of guarded subcommands are denied as publish or protected-branch changes
- `f-a7f228413c14` (low, deferred): git update-ref moves a protected branch with no rule, unlike git branch -f
- `f-abbb76e2f424` (low, deferred): Harmless lists include git log/show/diff --output and gh, which write files
- `f-ba7a5817d4a5` (medium, accepted): Valid -F message denied after any unrelated earlier command in the line
- `f-c08c4f51a6d3` (low, deferred): Git rules are skipped when the hook cwd is outside a work tree
- `f-c1f0f7e8e6f9` (low, deferred): Any git call with an unlisted global option is denied, without a rule id
- `f-d6f6a7a322bc` (info, deferred): localBranchExists does not clear GIT_DIR / GIT_WORK_TREE like its siblings
- `f-d8d398812614` (info, accepted): strip mode drops text after the scissors line that git strip keeps
- `f-ddacd51efa55` (low, deferred): cd inside a subshell or pipeline moves the guard's cwd but not the shell's
- `f-dffeceb144e6` (low, deferred): git rebase --update-refs rewrites a protected branch inside the rebased range
- `f-e96973c0eb0f` (low, deferred): git fetch with a refspec into a local protected branch is not guarded
- `f-f2d32769c7db` (low, deferred): matchLex accepts a shorter lexer command as a match, so -F - can read a foreign heredoc

Approved by Egor Morozov. Deferred findings carry the follow-up `Bash guard parsing hardening` (backstop: protected-branch and commit-msg checks in the repository git hooks of bolt git-guards-repo-hooks-87d7fac1), except `f-462c435791aa`: deny changes of core.hooksPath and of the hooks directory (git config, git -c) in the Bash guard and report them in hooks status (bolt git-guards-repo-hooks-87d7fac1). Accepted: `f-d8d398812614` (info, matches the story), `f-09876f841042` (decision: stricter reading; fixed through `f-b2ac2f0d3443`), `f-ba7a5817d4a5` (decision: option (a); fixed through the tests of `f-9788bbfaaa1d`), `f-398fed092526` (test passes, property exists).

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 188 files | CP-B Egor Morozov |
| 2 | amendment | c-a183dd0cd921 | integrations/specsmd/src/hook/bash-rules.test.ts | Egor Morozov |
| 3 | extension | f-079dd65f82ae, f-1ded85b670c9, f-398fed092526, f-68823e7a891a, f-8bb9d9209357, f-b2ac2f0d3443, f-bf63893bc6d0, f-c299f2cac7b2, f-e30e1d21e294, f-facc0cdcde70 | integrations/specsmd/src/hook/git-rules-findings.test.ts | gate |
| 4 | extension | f-9788bbfaaa1d, f-c299f2cac7b2 | integrations/specsmd/src/hook/git-rules-findings-r3.test.ts | gate |

Conflict `c-a183dd0cd921` (test-wrong): the new test expected `git status` allowed for a read-only role, the existing allowlist denies it; the command in the test was changed to `git diff`. Two stale fixture entries of the `ALLOWED` list in `bash-rules.test.ts` (`git reset --soft HEAD~1`, `git checkout -b topic`) were changed in the same amendment because the git rules now deny them on `main` / for a non-conforming name (procedural, recorded in `f-0bdb62973b13`, deferred). The conflict command for these two entries could not be registered in phase extending-tests.

## Residual Risks

- The Bash guard is best effort: indirect invocation, scripts and aliases are not inspected; unlisted forms are listed in the deferred findings. Enforcement for every command is delegated to the repository hooks of bolt `git-guards-repo-hooks-87d7fac1`.
- `f-462c435791aa`: an agent can still change `core.hooksPath` through the Bash guard until the follow-up lands.
- `git` calls with an unlisted global option are denied (fail closed) with a reason without a rule id (`f-c1f0f7e8e6f9`).

## Manual Criteria

None (all 19 criteria are covered by automated tests; functional verifier round 3: all 19 compliant).

## Deviations from the plan

- The plan text counts 21 criteria; the real number is 19 (4 + 3 + 4 + 3 + 5).
- The current branch is read with `git symbolic-ref --quiet HEAD` instead of `rev-parse --abbrev-ref HEAD`.
- Owned paths were extended at CP-A: `pre-tool-use.ts`, `pre-tool-use.test.ts`, `commit-message-cleanup.test.ts`, `commit-message-findings.test.ts`.
- The loop was re-initialised once at CP-A (abort and `init --reinit`) to snapshot `stub_files`; the previous state is kept in `verification.aborted-20261010T154909Z`.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt git-guards-bash-rules-87d7fac1 --name report --approved-by <human>`, then `aidlc-gate complete-check` and `bolt-complete.cjs`
