# Implementation Plan: human-interface-stop-hook-session-identity-93c27685

## Objective

`mainStop` decides whether a bolt runs outside the session by the session identity, not by the root of the hook cwd.
Closes f-00e50c4bdeaa, f-8d5551e77831, f-3c1e3410e83b, f-940c15822eea, f-98373506714c of
`human-interface-stop-hook-coordinator-93c27685`.

## Technical Approach

- Session root: `CLAUDE_PROJECT_DIR` of `HookEnv.vars` (real path), the cwd work tree root when unset or unresolvable.
- Worker session (`isWorker`: `AIDLC_ROLE` worker marker or `agent_id`): the isolation check is skipped; the bolt of its
  worktree blocks once per phase entry.
- Coordinator session: a bolt is isolated only when its `git.branch` starts with `bolt/` and the real path of
  `git.worktree` differs from the session root.
- Unreadable record (not ENOENT) and a failed path resolution: one stderr line, bolt treated as run by the session.

## Deliverables

- `integrations/specsmd/src/hook/session.ts`
- `integrations/specsmd/src/hook/stop-hook-session-identity.test.ts`

## Acceptance Criteria

AC-1..AC-3 of story `stop-hook-session-identity`.
