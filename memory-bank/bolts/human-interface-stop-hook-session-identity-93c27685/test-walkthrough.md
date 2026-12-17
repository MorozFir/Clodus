# Test Walkthrough: human-interface-stop-hook-session-identity-93c27685

## Summary

`integrations/specsmd/src/hook/stop-hook-session-identity.test.ts`, 9 cases; fixtures use the layout of
`aidlc-git bolt start --isolated` (git block and state only in the bolt worktree on `bolt/<id>`).

- AC-1: coordinator with cwd in the bolt worktree, phases implementing, verifying, triaging: allowed, state unchanged.
- AC-2: worker with `CLAUDE_PROJECT_DIR` at the bolt or topic worktree; coordinator with a session bolt: blocked once.
- AC-3: invalid YAML record and an unresolvable worktree: one stderr line, blocked; another checkout recorded without
  `bolt/`: blocked, no output.

## Results

- `npx vitest run src/hook/stop-hook-session-identity.test.ts src/hook/stop-hook-coordinator.test.ts src/hook/session.test.ts`:
  3 files, 55 tests passed.
- Repro check against `HEAD` `session.ts`: 6 of 9 new tests failed (AC-1 x3, AC-3 x3); the 3 AC-2 regression cases passed.
- `npx eslint src/hook/session.ts src/hook/stop-hook-session-identity.test.ts`: clean. `tsc --noEmit`: clean.
- Full suite: not run (skip-suite integration, one suite at the intent boundary).
