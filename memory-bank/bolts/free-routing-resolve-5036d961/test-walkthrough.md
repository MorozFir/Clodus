---
stage: test
bolt: free-routing-resolve-5036d961
created: 2026-12-15T10:20:00Z
---

## Test Report: free-routing

### Summary

- **Tests**: 6243 passed, 1 skipped (pre-existing), 0 failed; 513 files
- **Coverage**: not measured (run with `--coverage.enabled=false`)
- Command: `npx vitest run --coverage.enabled=false` in `integrations/specsmd`; typecheck, eslint and prettier check clean.

### Test Files

- [x] `integrations/specsmd/src/models/resolve/free-routing.test.ts` - config validation, routing reasons, property test of AC-2, cooldown state, CLI surface
- [x] `integrations/specsmd/src/models/cli/resolve.test.ts` - existing `resolve --json` test updated for the `routing` field

### Acceptance Criteria Validation

- ✅ **routing-rule-config AC-1..AC-4**: defaults, stage exclusion by name, unknown key, cooldown range
- ✅ **resolve-free-routing AC-1..AC-4**: routing, property test of the ordinary result, tdd worker excluded, `routing` in `--json`
- ✅ **cooldown-state AC-1..AC-5**: active block, past/missing/corrupt, atomic concurrent writes, clear, `.gitignore` entry

### Issues Found

None. `aidlc-git commit` never stages the state file because it is git-ignored.

### Notes

`resolve --json` now always carries `routing`; the assignment fields are unchanged. Run start and freeze still use ordinary resolution.
