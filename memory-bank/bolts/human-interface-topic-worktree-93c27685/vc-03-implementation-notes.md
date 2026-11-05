---
stage: implement
bolt: human-interface-topic-worktree-93c27685
created: 2026-11-05T10:00:00Z
---

# Implementation Notes - human-interface

## Summary

Closes finding f-45c73cae0411. In a bolt worktree, `resolveCoordinatorRoot` now compares the real path of the trusted
topic worktree with the real path of the bolt worktree and throws `AidlcError` with code `coordinator-root` when the
topic worktree is the bolt worktree or lies inside it. The error message names the resolved real path, the bolt
worktree and the trusted source. A trusted topic worktree outside the bolt worktree is returned unchanged, exactly as
`resolveTrustedLevel` names it. Because `aidlc-run ask` and the answer commands both call this resolver, they fail with
the propagated error and write no log.

## Files Changed

- [x] `integrations/specsmd/src/run/questions/worktrees.ts` - `resolveCoordinatorRoot` rejects a trusted topic
  worktree whose real path equals the bolt worktree or lies inside it, after the existing fail-closed and
  missing-worktree checks. A new private helper decides "same or inside" from the relative path between two real paths.
  The `sep` import was added from `node:path`, and the bilingual docstring of `resolveCoordinatorRoot` now describes the
  new rejection.

## Decisions

- **Reuse the existing `canonical` helper**: both paths go through the file's `canonical` function, the same real-path
  resolution `isInsideWorktree` uses. A symlink to the bolt worktree, a symlink into it, a path through a symlinked
  parent, and a relative `git.topic_worktree` such as `.` or `../wt` therefore all compare by their real location.
- **Equal counts as inside**: the new helper treats an empty relative path as a match. The existing
  `isInsideWorktree` excludes it, so that function is not reused.
- **Strict parent test**: a path counts as outside only when its relative path is exactly `..`, starts with `..`
  followed by the path separator, or is absolute. A sibling such as `wt-topic` next to `wt` is therefore outside, and a
  child directory whose name begins with two dots is still inside. The existing `isInsideWorktree` is left unchanged.
- **Unchanged return value**: on success the function returns the trusted `coordinatorRoot` as given, not its real
  path, so AC-2 behaviour stays as before.
- **Check in the resolver only**: the callers `ask.ts` and `commands.ts` and the module `trusted-root.ts` are not
  modified, as the plan's design table specifies.

## Deviations

None

## Conflicts Raised

None

## Green Gate

- Last green report: none yet; the green gate is run by the orchestrator
- Attempts in this round: 1

## Dependencies Added

- none

## Developer Notes

- Local runs: `topic-worktree.test.ts` passed 5 of 5. The two `guard-high-fixes.test.ts` files (hook and questions)
  passed 5 of 5. The whole `src/run/questions` directory passed 140 of 140 tests in 15 files. The repository has no
  `worktrees.test.ts`.
- The bolt permission profile denied the typecheck commands `npm run -w integrations/specsmd typecheck` and
  `npx tsc --noEmit`. The lint and format checks were part of the same denied invocation. None of these checks ran in
  this phase, so the green gate must still run typecheck, lint and format.
