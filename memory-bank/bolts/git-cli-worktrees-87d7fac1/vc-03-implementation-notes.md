---
stage: implement
bolt: git-cli-worktrees-87d7fac1
created: 2026-10-10T18:30:00Z
---

# Implementation Notes - git-cli

## Summary

The stubs of the bolt are replaced by working code. `aidlc-git` now has `topic start`, `stage start`, `bolt start` and
`status`; worktrees are created through an Orca provider (behind an `OrcaClient`) or a git provider, with the `git:`
blocks of `requirements.md` and `bolt.md` and the git events tables written in the new worktrees. `aidlc-gate init`
takes its base commit from `git.base_commit`, and `id check` carries the seven follow-ups of the foundation bolt.
The locked tests of `src/git` and `src/gate/loop` pass.

## Files Changed

- [x] `integrations/specsmd/src/git/worktree/refs.ts` - `assertRefName` (exit 3) and `assertConfigRefName` (exit 7) over `git check-ref-format --branch`; a name that git rewrites or an empty or dash-leading name is refused.
- [x] `integrations/specsmd/src/git/worktree/git-run.ts` - new; default git runner, commit lookup, branch lookup, the ancestor check and branch deletion shared by both providers.
- [x] `integrations/specsmd/src/git/worktree/git-provider.ts` - git provider: create (ref name check, path inside the root, existing path refused, `git worktree add -b`), list, and remove after the ancestor check and a registration check of the recorded path.
- [x] `integrations/specsmd/src/git/worktree/orca-client.ts` - real client over `orca` argv with `--json`; parses `status`, `create`, `rm`, `list`; adds `OrcaError` and `OrcaCreateError`.
- [x] `integrations/specsmd/src/git/worktree/orca-provider.ts` - Orca provider: creates through the client, verifies checkout, head equal to the base and no own commits, renames the branch when the name differs, removes through Orca after the ancestor check.
- [x] `integrations/specsmd/src/git/worktree/select.ts` - `selectProvider` with the fallback reason, `providerFor`, and the git provider directory rule.
- [x] `integrations/specsmd/src/git/state/git-state.ts` - read and atomic write of the `git:` block through the frontmatter document, creating the file when absent.
- [x] `integrations/specsmd/src/git/state/git-events.ts` - appends a row to the git events table, creating the table at the end of the log when absent.
- [x] `integrations/specsmd/src/git/commands/common.ts` - new; repository root and the refusal outcome, moved out of `cli.ts`.
- [x] `integrations/specsmd/src/git/commands/start-context.ts` - environment loading with configuration ref checks, provider session with the logged fallback, branch and ref lookups, reading the git block of an intent.
- [x] `integrations/specsmd/src/git/commands/start.ts` - `topic start`, `stage start`, `bolt start`.
- [x] `integrations/specsmd/src/git/commands/status.ts` - `status` text and JSON.
- [x] `integrations/specsmd/src/git/fetch.ts` - new; `git fetch --prune` with a non-empty failure reason and the common stale-remote warning.
- [x] `integrations/specsmd/src/git/errors.ts` - adds `IncompleteError` (exit 5).
- [x] `integrations/specsmd/src/git/cli.ts` - uses the shared helpers of `commands/common.ts`; registration of the new commands was already in place.
- [x] `integrations/specsmd/src/git/ids/check.ts` - follow-ups: hash mismatch of `--intent` is a usage error; a hashed bolt matches only its construction work branch or a branch recorded in a `bolt.md` `git:` block; common fetch warning including `--no-fetch`; empty-stderr fetch failure reported as exit status or signal.
- [x] `integrations/specsmd/src/gate/loop/commands-lifecycle.ts` - `init` base commit only: `git.base_commit` with the descent, branch and object checks; HEAD when the block or `base_commit` is absent.

## Decisions

- **Fallback only for a failed Orca create**: the Orca provider wraps a failed client `create` in a dedicated error; the session falls back to git only for that error and only before this run created anything, so a verification refusal never falls back and a run never mixes providers.
- **Base commit passed to `git worktree add`**: the git provider resolves the base ref to a commit first and passes the commit, so the recorded `base_commit` is the commit that was used.
- **Removal checks the registration**: both providers refuse to remove a recorded path that git does not list with the recorded branch, because recorded paths come from frontmatter.
- **Topic rollback**: if the inception branch cannot be created, the topic worktree and branch of this run are removed through the provider that created them against the base ref; a failure of the removal is reported together with the cause.
- **Stage start writes the whole current block**: the new stage worktree gets the block of the current tree with the stage keys set, so the block is complete even when the topic tip is older.
- **Hotfix base**: the hotfix topic starts from `<remote>/main`; the name `main` is a constant of the command.
- **Status states**: topic, inception and operations are `missing` when the recorded worktree or the branch is gone, `integrated` when the remote base contains the branch, otherwise `unmerged`; a bolt is `integrated` when `integrated_commit` is recorded, then `missing`, then `unmerged`; bolts of a non-legacy intent without a git block are not listed.
- **Recorded branches in `id check`**: for kind bolt the `git.branch` of `bolt.md` is read from the work tree and from the tree of every local and remote-tracking ref (one `git show` per ref); an unreadable block adds a warning.

## Deviations

None from the architecture, interfaces and dependencies of `vc-01-plan.md`. Additive items: `src/git/worktree/git-run.ts`, `src/git/commands/common.ts` and `src/git/fetch.ts` are new files inside `production_globs`; `GIT_EXIT.INCOMPLETE` (5) is used through the new `IncompleteError` for a failed fetch of `topic start`.

## Conflicts Raised

None

## Green Gate

- Last green report: not produced by this stage; the orchestrator runs the green gate
- Attempts in this round: 0

## Dependencies Added

None

## Developer Notes

- A failure while writing the state files after the worktrees are created leaves the worktrees in place (the files written are uncommitted, so the removal rule would refuse them).
- The shape of `orca worktree create --json` is an assumption verified only with a fake runner; a smoke run against the real runtime remains for CP-C.
