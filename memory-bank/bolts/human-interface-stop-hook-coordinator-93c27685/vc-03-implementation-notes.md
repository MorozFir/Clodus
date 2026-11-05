---
stage: implement
bolt: human-interface-stop-hook-coordinator-93c27685
created: 2026-11-05T15:10:00Z
---

# Implementation Notes - human-interface

## Summary

Story `stop-hook-coordinator-session`. The stop hook used to block the coordinator session with "Bolt <id> is in phase
implementing, which runs without a human" for a bolt that a worker runs in its own bolt worktree. `mainStop` in
`session.ts` now skips an active bolt when the `git:` block of its `bolt.md` names a `worktree` whose real path differs
from the real path of the session work tree root. A skipped bolt is only read: the hook does not take its verification
lock and does not write its state. A bolt that the session runs itself (recorded worktree equal to the session root by
real path) and a bolt without a readable record still block once per phase entry, as before. All 15 tests of
`stop-hook-coordinator.test.ts` and all 31 tests of `session.test.ts` pass.

## Files Changed

- [x] `integrations/specsmd/src/hook/session.ts` - Stop hook and session-start context. A new private async helper
  decides whether a bolt runs outside the session. It reads the `git:` block of the bolt file through `readGitBlock`
  from `git/state/git-state.ts` and takes its `worktree` value. A value relative to the session root is resolved against
  that root. The helper returns true only when the real paths of the recorded worktree and the session root both
  resolve and differ. `mainStop` calls it after the existing cheap checks (degraded state, non-automatic phase, already
  blocked) and before `mutateState`, so a skipped bolt never reaches the lock or the state write. `sessionStart` is
  unchanged. The docstring of `mainStop` names the new skip.

## Decisions

- **Fail closed to the session bolt**: these cases all count as "executed by the session" and keep the existing block:
  a missing `bolt.md`, a frontmatter that cannot be read or parsed, no `git:` block, no `worktree` key, an empty
  `worktree`, and a worktree path that does not resolve on disk (for example a removed bolt worktree). Only a resolvable
  foreign worktree turns the block off. The block is a guard, so an unclear record keeps it.
- **No schema check**: the helper reads `worktree` from any `git:` block and does not require `schema:
  aidlc-git-state/v2`. The plan defines isolation by the recorded worktree alone, and the field has the same meaning in
  every block written by `bolt start`.
- **Real-path comparison on both sides**: symlinks in the recorded path and in the session root are resolved before the
  comparison. A symlink to the session root is therefore a session bolt, and a symlink to a bolt worktree is isolated.
- **Session root is the work tree root**: the comparison uses the root returned by `findWorktreeRoot`, not the hook
  `cwd`. A stop from a subdirectory of the topic worktree therefore still recognises the session bolt.

## Deviations

None

## Conflicts Raised

None

## Green Gate

- Last green report: not run in this attempt. The green gate is run by the orchestrator.
- Attempts in this round: 1

## Dependencies Added

None

## Developer Notes

- The skip fails open for a `bolt.md` that names a foreign worktree, as the security surface of the plan records. The
  gates still enforce the phase rules for that bolt.
- Checks run: vitest on `stop-hook-coordinator.test.ts` and `session.test.ts`, `npm run typecheck` and `npm run lint`,
  all clean. The prettier check could not be run because the bolt permission profile does not allow it.
