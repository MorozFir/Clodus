---
stage: test
bolt: verifier-registry-selection-5036d961
created: 2026-12-15T13:30:00Z
---

## Test Report: verifier-registry

### Summary

- **Tests**: 6358 passed, 1 skipped of 6359 (full run of `npx vitest run`, 521 files); the files changed after that run (`custom-role.test.ts`, `verifiers-config.test.ts`, `schema.test.ts` formatting) were rerun separately: 32 of 32 passed.
- **Coverage**: not measured in this bolt (thresholds of `memory-bank/verification.yaml` are not part of the simple bolt type).
- **Static checks**: `npm run typecheck`, `npm run lint`, `npm run format:check` pass; `aidlc-sync verify` reports drift 0.

### Test Files

- [x] `integrations/specsmd/src/gate/verifiers/registry.test.ts` - entry validation, role order, selection rules, registry reader, readiness check.
- [x] `integrations/specsmd/src/gate/tests/verifiers-config.test.ts` - config keys, defaults, selection refusals, snapshot restore, legacy snapshot, schema.
- [x] `integrations/specsmd/src/gate/ledger/custom-role.test.ts` - custom role in report validation, schemas, reporter order, ledger rounds and rendering.
- [x] `integrations/specsmd/src/gate/loop/verifier-selection.test.ts` - init, status, expect, ingest and `verifier check` through the gate CLI.
- [x] `integrations/specsmd/src/hook/custom-verifier.test.ts` - read-only rule, single output path and stop hook of a custom role.
- [x] `integrations/specsmd/src/models/catalog/custom-verifier.test.ts` - stage `verify.<id>`, override, coverage, capture stage.
- [x] `integrations/specsmd/src/models/runs/capture-custom.test.ts` - run record of a custom agent.
- [x] Updated existing tests whose assertion depended on the closed role list: `validate.test.ts`, `state.test.ts`, `schema.test.ts`, `gate-cli.test.ts`.

### Acceptance Criteria Validation

- ✅ **custom-verifier-registry AC-1..AC-6**: covered by the files above; AC-5 by the unchanged pass of the existing gate, ledger and resolve suites.
- ✅ **verifier-selection AC-1..AC-4**: init snapshot, refusals without writing, later changes not affecting a running loop, ingest over selected roles only.
- ✅ **verifier-selection AC-5**: status lists the selected roles; the concurrency limit is applied by the coordinator over the selected roles (text of the verify stage), not by gate code.

### Issues Found

None open. Existing tests that asserted rejection of a well-formed unknown role id were changed to a malformed id, because membership is now checked against the registry at command level.

### Notes

No hidden-test or coverage gate applies to this simple bolt. Skill and documentation work remain in `verifier-registry-create-skill-5036d961`.
