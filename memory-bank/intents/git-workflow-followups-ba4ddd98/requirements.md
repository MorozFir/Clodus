---
intent: git-workflow-followups-ba4ddd98
phase: inception
status: inception-complete
created: 2026-10-11T13:30:00.000Z
updated: 2026-10-11T13:30:00.000Z
git:
  topic_branch: fix/git-workflow-followups
  base_branch: dev
  topic_worktree: /home/morozfir/orca/workspaces/Clodus/fix-git-workflow-followups
  inception_branch: fix/git-workflow-followups--inception--git-workflow-followups-ba4ddd98
  inception_worktree: /home/morozfir/orca/workspaces/Clodus/fix-git-workflow-followups-inception-git-workflow-followups-ba4ddd98
  operations_branch: null
  operations_worktree: null
  provider: orca
  inception_provider: orca
  inception_integrated_commit: 5bf102030a93fc226b7ea3f262e8318db34a9c32
---

# Requirements: git-workflow-followups-ba4ddd98

## Intent Overview

**Type**: Bug fix / follow-up (brown-field). Closes the items left open by intent `git-workflow-87d7fac1` (PR #4) and
`gate-checkpoint-reject-eaffd9bd` (PR #3), as listed to the developer on 2026-10-11 and approved for parallel,
automatic execution (decisions taken with the recommended option, recorded as Egor Morozov).

## Functional Requirements

### FR-1: Bash guard parsing hardening
- **Description**: Close the bypasses of the git rules of the `aidlc-hook pre-tool-use` Bash guard deferred by bolts
  `git-guards-bash-rules-87d7fac1` (follow-up "Bash guard parsing hardening") and `git-guards-repo-hooks-87d7fac1`
  (option abbreviations, rename-section into include, GIT_CONFIG_* forms, merge editor template in commit-msg).
- **Acceptance Criteria**: every deferred finding of those ledgers is fixed with a repro test, or shown to be covered
  by the repository hooks with a test, or accepted with a rationale; a command whose git subcommand, branch operand or
  message source cannot be resolved statically is denied.
- **Priority**: Must

### FR-2: Hook file mode test independent of umask
- **Description**: `src/hook/git-hook-wrappers.test.ts` fails when the checkout umask is 002 (mode 0775 instead of
  0755); git tracks only the executable bit.
- **Acceptance Criteria**: the test checks that each hook is executable by the owner and not writable by others
  beyond what git restores, and passes with umask 002 and 022; `aidlc-git hooks status` reports a hook without the
  executable bit.
- **Priority**: Must

### FR-3: Gate report history after resume
- **Description**: `aidlc-gate resume` resets the green attempt counter, so a later green rewrites
  `gates/green-<round>-<n>.json` of an earlier attempt (observed in bolt `checkpoint-reject-gate-eaffd9bd`). Also the
  findings deferred by that bolt: f-141ab642e1ed (escalation text counts a consumed red as failed), f-a9b11f6ad75e
  (CP-B reject with a missing lock file reports a raw ENOENT), f-aba0d8709fa8 (failed lock restore hides the save error).
- **Acceptance Criteria**: no gate report file is ever overwritten (next free attempt number per gate and round);
  `report` lists every attempt; the three findings are fixed with tests.
- **Priority**: Must

### FR-4: Live check of the Orca provider
- **Description**: the Orca provider of `aidlc-git` was tested only against a fake; the real `orca worktree create
  --json` reply shape and `orca worktree rm` behavior (branch deleted) must be checked against a live runtime.
- **Acceptance Criteria**: an opt-in test (environment variable `AIDLC_GIT_LIVE_ORCA=1`, skipped otherwise) creates a
  worktree through the real Orca CLI in a temporary repository registered with Orca or, if registration is not
  possible, records the reply of `orca worktree create --json` from a repository Orca already knows and validates it
  against the parser of the provider; the fake's fixture is updated to the recorded real shape; evidence of the live
  run (2026-10-11 `aidlc-git topic start` of this intent) is recorded.
- **Priority**: Should

## Non-Functional Requirements

- Same conventions as `integrations/specsmd` (argv only, bilingual comments, Conventional Commits, no attribution).
- Gate runs follow the resource rule: MemAvailable above 1800 MB, load below 8, lock directory
  `/tmp/claude-1000/git-workflow-gate.lock`.

## Decisions

| # | Decision |
|---|----------|
| D1 | One unit per area, one bolt per unit, all three in parallel; FR-2 belongs to the guard unit |
| D2 | Code bolts use `tdd-verified-construction-bolt` |
| D3 | Checkpoints and dispositions are taken with the recommended option (delegated by the developer) |
