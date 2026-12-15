---
stage: test
bolt: free-routing-fallback-5036d961
created: 2026-12-15T12:40:00Z
---

## Test Report: free-routing

### Summary

- **Tests**: 6263 passed, 1 skipped (pre-existing), 0 failed; 514 files
- **Coverage**: not measured (run with `--coverage.enabled=false`)
- Command: `npx vitest run --coverage.enabled=false` in `integrations/specsmd`; typecheck, eslint and prettier check clean.
- The full run started before a lint-only edit of the test file (removed an unused `async`); the 20 tests of the file passed before it and typecheck, eslint and prettier ran after it.

### Test Files

- [x] `integrations/specsmd/src/run/fallback.test.ts` - classifier fixtures (captured `provider.no-route`, 429, rate, quota, limit, unreachable), property test of plain output, `aidlc-run fallback` end to end (start routed to opencode, one relaunch in the same worktree, cooldown, attempt record, no second fallback, finish record fields), subagent relaunch, refusals, freeze routing, free usage table and `audit_log: off`

### Acceptance Criteria Validation

- ✅ **limit-error-fallback AC-1..AC-6**: relaunch on the main client, other classes without relaunch, one fallback per bolt, table-driven classifier with a captured fixture, `prepared_ms` under 5000 and the partial-work brief, routing in start and freeze
- ✅ **free-usage-report AC-1..AC-3**: rows by client and model, `fallback_from` and `fallback_reason` on the fallback record, unavailable statement with `audit_log: off`

### Issues Found

A fallback run and the failed attempt can share a start time; the record lookup of `finish` now distinguishes them by the fallback marker. Edits outside `owned_paths`: `models/resolve/freeze.ts` and `models/cli/freeze.ts` (AC-6); the coordinator did not answer the scope question.

### Notes

Dispatch of a subagent or session relaunch is left to the coordinator, which gets the spawn spec in the result.
