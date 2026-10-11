---
stage: implement
bolt: orca-live-check-smoke-ba4ddd98
created: 2026-10-11T17:30:00Z
---

# Implementation Notes - orca-live-check

## Summary

The Orca provider now waits for the asynchronous worktree removal before touching the branch. A rerun of
`aidlc-git integrate` after a completed integration exits 0 as already integrated. The inception commit now stages the
`bolt.md` files of the intent and the story index. The locked tests of the bolt pass.

## Files Changed

- [x] `integrations/specsmd/src/git/worktree/orca-provider.ts` - new optional `removal` option (timeout 30000 ms, interval 250 ms); `remove` polls `git worktree list` until the path is unregistered, refuses with exit 3 naming the worktree and branch on timeout, deletes the branch only if it still exists and tolerates a branch that vanished during the deletion.
- [x] `integrations/specsmd/src/git/commands/integrate-resolve.ts` - new `IntegratedWork` type (`state: "branch-gone"`); `resolveWorkBranch` returns it for a missing branch with a recorded integration; a missing branch without a record still refuses.
- [x] `integrations/specsmd/src/git/commands/integrate.ts` - returns exit 0 with "already integrated" text and a `message` field in the JSON result when the work is `branch-gone`; merges, removes and deletes nothing.
- [x] `integrations/specsmd/src/git/commands/commit-files.ts` - new `listIntentBolts` listing bolt directories whose `bolt.md` names the intent; invalid directory names and unreadable records are skipped.
- [x] `integrations/specsmd/src/git/commands/commit-paths.ts` - `stagePaths` takes an optional `intentBolts` list and adds their `bolt.md` paths for the inception stage; remains pure.
- [x] `integrations/specsmd/src/git/commands/commit.ts` - passes the listed bolts for inception and appends `memory-bank/story-index.md`.

## Decisions

- **Branch-gone state as a separate type**: a discriminated result instead of an empty-string worktree or branch, so `integrate.ts` cannot try to delete a missing branch.
- **`message` field in the JSON result**: in `--json` mode the text is not printed, and the locked tests look for "already integrated" in the output.
- **Story index appended in `commit.ts`**: the existing `stagePaths` test expects only the intent directory for an inception call without bolts.
- **Branch deletion in the provider**: done with a direct `git branch -D` and an existence re-check, because the shared `deleteBranch` helper fails when the branch disappears between the check and the call.

## Deviations

None.

## Conflicts Raised

Conflict `c-3f9fea16cac8` (procedural): the lint rule `no-unnecessary-type-assertion` flagged the type assertion at line 55 of the locked file `orca-provider-remove.test.ts` once `removal` became a declared option. Raised by the orchestrator, resolved `test-wrong` by Egor Morozov; the assertion was removed and the lock moved to epoch 2 (amendment).

## Green Gate

- Last green report: none yet (the gate was not run by the implementer)
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

Lint and typecheck are clean after the amendment of conflict `c-3f9fea16cac8` (see Conflicts Raised).
