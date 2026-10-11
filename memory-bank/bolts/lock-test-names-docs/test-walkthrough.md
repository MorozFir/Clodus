---
stage: test
bolt: lock-test-names-docs
created: 2026-10-11T18:58:54Z
---

## Test Report: lock-test-names

### Summary

- **Tests**: 45/45 passed (two targeted test files that read `memory-bank/verification.yaml`); documentation checks 5/5 passed
- **Coverage**: n/a (documentation-only bolt, no source code changed)

### Test Files

- [x] `integrations/specsmd/test/e2e/verification-config.test.ts` - the project `memory-bank/verification.yaml` still parses and validates after the added comments (22 tests)
- [x] `integrations/specsmd/src/gate/tests/schema.test.ts` - configuration and lock schemas unchanged and valid (23 tests)

Documentation checks (manual, reproducible with grep):

- [x] Structure parity EN/RU per file: same number of headings, table rows, code fences, list items, numbered steps and anchors (configuration: 24/166/10/20/0/1; loop: 22/98/26/28/35/1)
- [x] Every quoted message and field name in the new text (15 strings: lock warnings, refusal, stability problem, `not-in-report`, `unchanged_name_changes`, `source_transitions`, `names_sources`, ...) occurs in non-test source under `integrations/specsmd/src`
- [x] Links: `loop.md#test-names-of-the-lock` resolves in both trees (shared anchor)
- [x] No mention of agents or generated content in the changed documentation
- [x] `memory-bank/verification.yaml` parses as YAML; ts profile sets `list: [npx, vitest, list, "--json={out}"]`, go profile sets `list: null`, both with EN/RU comments

### Acceptance Criteria Validation

- ✅ **docs en/ru describe commands.list for ts and go, names_source, unresolved_titles, unreported_tests and compatibility of existing locks, identical content in the same files**: configuration.md 3.2, 3.3, 3.6, 3.7, 5.2, 7; loop.md 7, 7.1, 7.2, 7.3, 8
- ✅ **configuration key table lists commands.list for both profiles**: command table row `list` and the per-profile `commands.list` table in 3.3
- ✅ **verification.yaml: ts list command and go choice with bilingual comments**: present

### Issues Found

None. The edited Markdown and YAML files are not prettier-clean, as they were not before the change; the existing layout is kept.

### Notes

The full test suite was not run (documentation-only change; the coordinator ran typecheck, lint, build and the
`src/gate` tests on the merged topic).
