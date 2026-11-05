---
stage: implement
bolt: git-model-residuals-93c27685
created: 2026-11-03T00:30:00Z
---

# Implementation Notes - git-model

## Summary

Six behavioural changes in existing modules of `integrations/specsmd/src/git`. `intent finish` now checks the built
branch `bolt/<id>` of every bolt record of the intent; the integration history is read with `--grep` filters and a
failed or oversized walk is a refusal naming the ref; `bolt start` ignores a regular file named like a bolt id; the
deciding record outside the current tree is chosen by content in `status` and in `readIntegrationIntent`; the status
refusal for a record that cannot be parsed appends the file and the parse error. The six locked test files pass.

## Files Changed

- [x] `integrations/specsmd/src/git/finish/checks.ts` - `checkBoltRecords` adds `bolt/<directory name>` of every bolt record of the intent (except the topic branch) to the branches handed to `checkWorkBranches`; the id is the directory name, never parsed from a branch name.
- [x] `integrations/specsmd/src/git/state/integration.ts` - `IntegrationHistory.read` adds two OR-combined `--grep` filters (lines starting with `Bolt:`, subject `merge(...): integrate bolt `) to `git log`; an error thrown by the runner is wrapped in a `RefusalError` (exit 3) naming the ref and the root, with the cause attached. `find` is unchanged.
- [x] `integrations/specsmd/src/git/commands/start.ts` - `assertNoActiveSession` treats ENOTDIR like ENOENT when reading `bolt.md`.
- [x] `integrations/specsmd/src/git/commands/status-sources.ts` - new `RecordHolder` type and `orderHolders` (v2 block first, then the worktree named by `topic_worktree` or holding the block's topic branch, then path order); `SourceReader` collects read and parse problems per file (`problemsOf`) and exposes `branchOfTree`.
- [x] `integrations/specsmd/src/git/commands/status.ts` - `intentBlock` keeps the current tree first when it holds the record, otherwise orders the holders with `orderHolders`; the refusal for a non-v2 or unreadable record keeps the convert instruction and appends the collected problems.
- [x] `integrations/specsmd/src/git/commands/integrate-resolve.ts` - `readIntegrationIntent` orders the candidate worktrees with `orderHolders` instead of taking `found[0]`; the preference for the recorded stage branch is kept on top of that order.

## Decisions

- **Shared ordering function**: one `orderHolders` serves `status` and `integrate`, so both choose the same record for any worktree order. Alternative, two local sorts, was rejected as a source of divergence.
- **Grep patterns are fixed strings of the code**: no user text reaches `git log`; matching stays exact in `find`.
- **Problems stored in the reader**: the refusal text is built where the decision is made, from problems collected while reading, instead of changing the warning channel.

## Deviations

None.

## Conflicts Raised

None.

## Green Gate

- Last green report: none yet (run by the coordinator)
- Attempts in this round: 1 (implementation attempt; the six changed test files pass with `vitest run`, 16 tests)

## Dependencies Added

None.

## Settlement of the findings (git-integration-robustness#AC-4)

| Finding | State | Evidence |
|---------|-------|----------|
| f-0336f767e732 | already closed | `commands/integrate-single-merge.test.ts` "single-merge-integration#AC-2 the merge commit has the subject ... and exactly the trailers Bolt and Intent" |
| f-5e3d88dd1043 | already closed | `commands/status-converted-blocks.test.ts` "f-5e3d88dd1043 configurable-target-branch#AC-6 ... refused until its block is converted" |
| f-a57d6bff14e3 | already closed | `commands/start-session-unparsable-record.test.ts` "f-a57d6bff14e3 session-bolt-on-topic#AC-5" |
| f-dd5044302d9f | fixed (recorded branch already closed by `commands/finish-git-state.test.ts` "f-dd5044302d9f a recorded bolt/<bolt-id> ... is reported") | `finish/checks-bolt-branches.test.ts` (unrecorded and other-branch cases) |
| f-f2956cc39b06 | already closed | `commands/start-legacy-unreadable.test.ts` "f-f2956cc39b06 session-bolt-on-topic#AC-5" |
| f-11e061bfe38e | already closed | `ids/check-old-work-branch.test.ts` "f-11e061bfe38e an old work branch without a record does not take the bolt id" |
| f-1b791c22b805 | already closed | `state/verify-loop-legacy.test.ts` "f-1b791c22b805 f-a14bd50653ee upstream-sync-policy#AC-3" |
| f-a14bd50653ee | already closed | `state/verify-loop-legacy.test.ts` "f-a14bd50653ee upstream-sync-policy#AC-3 ..." |
| f-d8ec12211553 | fixed | `state/integration-history.test.ts` |
| f-387cef3bfbf2 | fixed | `commands/start-scan-enotdir.test.ts` |
| f-5a0a9008082e | already closed by behaviour (`start.ts` refusal, `legacy-intent-refusal.test.ts` for the shared message); regression test added | `commands/start-intent-unconverted.test.ts` (passes before and after the change) |
| f-65d4bb85df9a | fixed | `commands/status-unreadable-record.test.ts` |
| f-b58c0af0edd0 | fixed | `commands/status-deciding-record.test.ts` |

No finding ends in `accepted`.

## Developer Notes

The current tree stays the first source of the record in `status`; only holders outside it are reordered. The `--grep`
filter relies on `git log` matching `^` at the start of each message line.
