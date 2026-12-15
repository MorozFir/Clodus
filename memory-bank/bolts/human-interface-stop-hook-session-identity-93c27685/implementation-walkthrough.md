# Implementation Walkthrough: human-interface-stop-hook-session-identity-93c27685

## Summary

`integrations/specsmd/src/hook/session.ts`:

- `sessionRootOf(env, cwdRoot)`: session root from `CLAUDE_PROJECT_DIR` of `env.vars`; on a resolution error one stderr
  line and fallback to the cwd root. Fixes f-00e50c4bdeaa, f-8d5551e77831: a coordinator whose hook cwd lies in an
  isolated bolt worktree outside the topic worktree no longer compares the recorded worktree with itself.
- `runsElsewhere(boltFile, sessionRoot, stderr)`: requires `git.branch` with prefix `bolt/` (f-98373506714c); a read
  error other than ENOENT and a failed `realpath` write one stderr line (f-3c1e3410e83b, f-940c15822eea) and return false.
- `mainStop`: the isolation check runs only for a non-worker session.

## Deviations from Plan

None.

## Developer Notes

`stop-hook-coordinator.test.ts` needed no amendment: its fixtures record `bolt/<id>` branches and pass no `env.vars`,
so the session root equals the cwd root as before.
