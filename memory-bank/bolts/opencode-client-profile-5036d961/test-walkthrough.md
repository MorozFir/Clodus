---
stage: test
bolt: opencode-client-profile-5036d961
created: 2026-12-15T08:44:53Z
---

## Test Report: opencode-client

### Summary

- **Tests**: 1095/1095 passed (npx vitest run src/models src/run, 117 files)
- **Coverage**: not measured

### Test Files

- [x] `integrations/specsmd/src/models/discover/opencode-client.test.ts` - descriptor, profile validation, Orca launch without effort, subagent refusal, free discovery, error-event probe, unavailable client.

### Acceptance Criteria Validation

- ✅ **opencode-client-profile AC-1..AC-4**: covered by the test file; resolve outputs for configs without opencode unchanged (existing suites pass).
- ✅ **discover-free-models AC-1..AC-4**: covered by the test file.

### Issues Found
None. Existing catalogue and docs-example tests were updated for the new client.

### Notes
tsc and eslint clean for src/models and src/run.
