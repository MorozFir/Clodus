---
stage: implement
bolt: human-interface-symlink-roots-93c27685
created: 2026-11-05T13:56:00Z
---

# Implementation Notes - human-interface

## Summary

A topic worktree whose real path is the bolt worktree or lies inside it is now refused in both places that accepted
it. `topicLevel` in `trusted-root.ts` returns `fail-closed` for such a `git.topic_worktree` before the work tree list
is consulted (closes f-0a9981c3d95d). `decisionLogRoot` in `gate/loop/context.ts` skips a candidate whose real path is
inside the bolt worktree as well as one equal to it (closes f-c2713ef207d4). Both checks use one new exported
containment helper of `trusted-root.ts` that compares real paths by relative-path computation.

## Files Changed

- [x] `integrations/specsmd/src/autonomy/trusted-root.ts` - New exported helper `isWithinPath` tells whether a path equals a directory or lies below it, using the relative path between them. The `node:path` import also takes `isAbsolute`, `relative` and `sep`. In `topicLevel`, once the real path of the named topic worktree is known (non-null), it is compared with the real path of the bolt worktree `root` (`canonical`). If it is contained, the result is `fail-closed`, and the reason names the `git.topic_worktree` value, `requirements.md`, the base commit, the resolved topic worktree path and the real bolt worktree path. This check runs before `listWorktrees`, so such a path supplies neither the level nor `coordinatorRoot`. The fallback that reads the level from the topic branch is not reached for it either.
- [x] `integrations/specsmd/src/gate/loop/context.ts` - `decisionLogRoot` now skips a candidate whose real path is contained in the real path of `ctx.root` (`isWithinPath`), where before it skipped only on string equality. The next candidate (main work tree) or the existing exit 3 `ConditionError` follows unchanged. The docstring states the containment rule. The import list from `trusted-root.js` adds `isWithinPath`.

## Decisions

- **Containment by relative path on real paths**: Both sides are passed through `canonical` (realpath, or the resolved path when it does not exist), and the relative path from the bolt worktree to the candidate is examined. Empty, or not `..`, not starting with `..` plus separator and not absolute, means inside. Unlike a string prefix check, this gives the right answer for a sibling such as `wt-other` next to `wt`, for `x/..` segments and for symlinks in any component.
- **One shared helper in `trusted-root.ts`**: `context.ts` already imports `canonical` and `mainWorktree` from that module, so the helper sits next to `canonical` and both call sites share one definition. The test of the gate loop replaces only `resolveTrustedLevel` with `vi.mock` and spreads the real exports, so the helper stays real there.
- **Refusal in `topicLevel` also covers the topic-branch fallback**: The check returns `fail-closed` instead of only skipping the work tree list. If it only skipped the list, the topic-branch fallback would still return `coordinatorRoot` set to the inside path. That path then becomes a log root candidate, which plan step 1 rules out.
- **Containment in one direction only**: Only a topic worktree equal to or below the bolt worktree is refused. A topic worktree that contains the bolt worktree (for example, a main work tree that holds nested worktrees) is not refused. The stories and the plan do not cover that case.

## Deviations

None

## Conflicts Raised

- `c-86189f792dc6` (test-wrong, resolved procedurally by the coordinator): the locked test file `integrations/specsmd/src/run/questions/topic-worktree.test.ts` of bolt `human-interface-topic-worktree-93c27685` expected `resolveTrustedLevel` to return `trusted` for a topic worktree inside the bolt worktree, which contradicts `topic-level-symlink-in-bolt-worktree#AC-1`. The file was added to `owned_paths` and its 5 tests were amended to the `fail-closed` contract (test names kept); lock epoch 2.

## Green Gate

- Last green report: `verification/gates/green-0-2.json` (attempt 2 passed; attempt 1 failed on the 5 tests of `topic-worktree.test.ts` above).
- Attempts in this round: 2

Local runs with the plan's test command, per file:

- `integrations/specsmd/src/autonomy/symlink-roots.test.ts`: 11 of 11 passed.
- `integrations/specsmd/src/gate/loop/symlink-roots.test.ts`: 11 of 11 passed.
- `integrations/specsmd/src/autonomy/trusted-root.test.ts`: 13 of 13 passed (regression).

The bolt's permission profile denied the prettier and eslint commands, so formatting, lint and typecheck were not run
locally and are left to the green gate.

## Dependencies Added

None

## Developer Notes

- `canonical` falls back to the lexically resolved path when `realpath` fails. A `git.topic_worktree` that does not exist is already turned into `null` by the existing directory check, so the containment check only ever sees existing directories.
- The reason of the refusal contains the real path of the bolt worktree, which the AC-1 tests of `autonomy/symlink-roots.test.ts` assert.
