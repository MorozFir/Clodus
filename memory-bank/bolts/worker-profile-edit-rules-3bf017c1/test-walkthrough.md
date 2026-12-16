---
stage: test
bolt: worker-profile-edit-rules-3bf017c1
created: 2026-12-15T17:49:16Z
---

## Test Report: worker-profile

### Summary

- **Tests**: 6372/6373 passed (1 skipped in an existing run test); targeted profile and hook tests 39/39 passed.
- **Coverage**: 93.1% statements and lines overall; `src/run/profile.ts` is at 100% statements and 98.11% branches.
- **Commands**: `npm run test -w integrations/specsmd` passed (522 test files); `npm run typecheck -w integrations/specsmd` and `npm run lint -w integrations/specsmd` passed; Prettier check on the two owned files passed.

### Test Files

- [x] `integrations/specsmd/src/run/profile.test.ts` - tests edit-only path rules: no `Write(` rule in allow or deny of direct and started profiles, and `Edit(` rules for every allow and deny path pattern. Existing profile tests pass unchanged.
- [x] `integrations/specsmd/src/hook/worker-profile.test.ts` - existing hook tests for Write, Edit, MultiEdit and NotebookEdit on guarded paths pass unchanged (23/23).

### Acceptance Criteria Validation

- ✅ **AC-1**: `permissions.allow` and `permissions.deny` of directly built and started profiles contain no `Write(` entry.
- ✅ **AC-2**: every path pattern formerly having a `Write(...)` entry has its `Edit(...)` entry: worktree allow paths (bolt directory, owned paths, unit directory, with directory forms) and deny paths (verification `state.json`, `findings.json`, `test-lock.json`, `conflicts.json`, `gates/**`, `.claude/**`, `run-state.json` in the bolt worktree and the coordinator root).
- ✅ **AC-3**: existing hook tests for Write, Edit, MultiEdit and NotebookEdit on guarded paths pass unchanged.

### Issues Found

None in the test suite. `npm run format:check -w integrations/specsmd` reports a pre-existing formatting issue in `src/hook/stop-hook-session-identity.test.ts`, outside the owned paths and left unchanged per coordinator instruction.

### Notes

The first full-suite invocation hit a 300-second tool timeout after most tests; a rerun with a longer timeout completed with 522 passed files and 6372 passed tests.
