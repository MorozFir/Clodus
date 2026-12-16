---
stage: test
bolt: verifier-selection-gate-3bf017c1
created: 2026-12-16T09:58:00Z
---

## Test Report: verifier-selection

### Summary

- **Tests**: `npx vitest run integrations/specsmd/src/gate integrations/specsmd/src/run`: 180 files, 1990/1990 passed.
- **Coverage**: not measured (targeted run; full suite at the intent boundary).
- **Static**: typecheck and lint of `integrations/specsmd` passed. `prettier --check` not run (no permitted command).

### Test Files

- [x] `gate/verifiers/registry.test.ts` - selector rules, no default fallback
- [x] `gate/tests/verifiers-config.test.ts` - snapshot field, legacy snapshot, resolver without required selection
- [x] `gate/loop/verifier-selection.test.ts` - `init` refusals, `status` output
- [x] Fixtures: `shared`, `gate/loop` and `git` test helpers, `autonomy` and gate tests with their own `bolt.md`

### Acceptance Criteria Validation

- ✅ **init-refuses-unselected-roles AC-1 to AC-4**: refusals with the config exit code, no state written
- ✅ **init-refuses-unselected-roles AC-5**: key accepted by the resolver used by `aidlc-run start`
- ✅ **selection-recorded-in-state AC-1 to AC-3**: recorded, printed, legacy snapshot read

### Issues Found

An earlier run of `autonomy`, `run`, `git`, `shared`, `hook`, `models`, `metrics` and `gate` had 71 failures in 10
files under `AIDLC_ROLE=worker`, to be rerun with the variable unset:
`autonomy/autonomy-level`, `autonomy/decide-allowed`, `hook/bash-rules-autonomy-hook`, `hook/hook-cli`,
`hook/hook-spawn`, `hook/pre-tool-use-mcp-controls`, `git/commands/delivery-findings`, `git/commands/hardening-flow`,
`git/commands/hardening-publish`, `git/commands/publish`. The inspected messages are worker-role and permission-profile
refusals; a search of the `autonomy`, `hook` and `git/commands` output found no verifier selection refusal. These files
were not rerun without the variable.

### Notes

`default_roles` stays a valid configuration key as the suggested selection.
