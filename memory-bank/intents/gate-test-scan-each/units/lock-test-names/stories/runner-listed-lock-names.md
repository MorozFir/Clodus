---
id: runner-listed-lock-names
unit: lock-test-names
intent: gate-test-scan-each
status: complete
priority: must
created: 2026-10-09T20:09:24.000Z
assigned_bolt: lock-test-names-runner-list
implemented: true
---

# Story: runner-listed-lock-names

## User Story

**As a** bolt owner
**I want** the lock to record the test names the runner lists
**So that** locked names match the names the runner reports for parametrised tests

Requirement: FR-1

## Acceptance Criteria

- [ ] **Given** a vitest test file with `describe.each(table)("$name case", ...)`, `it.each(table)("adds %i", ...)`, `test.each` and `it(`title ${x}`)` inside a `for` loop, **When** `aidlc-gate lock` runs, **Then** the locked `tests` of that file equal, as a set, the names of a `vitest run --reporter=json` of the file (titles joined with ` > `)
- [ ] **Given** the ts profile with `commands.list: [npx, vitest, list, "--json={out}"]`, **When** `lock` runs, **Then** the list command runs once as an argument array with the configured command timeout, no test is executed, and every listed file inside `test_globs` gets `names_source: runner`
- [ ] **Given** a red gate that accepted planned ids including `it.each` tests, **When** `lock` runs, **Then** every accepted planned id is in the lock
- [ ] **Given** an unchanged work tree, **When** `lock` is computed twice, **Then** the `files` section is byte-identical (names sorted deterministically)

## Technical Notes

- `vitest list --json={out}` writes `[{"name","file"}]`; `name` already uses ` > `. Measured: 2168 tests in 19 s.
- Profile key `commands.list` (optional, may be `null`); `{out}` filled by the gate like `test`.

## Dependencies

### Requires
- None

### Enables
- lock-names-source-fallback, additive-check-name-source, go-dynamic-subtest-names, unreported-locked-tests-signal

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| The list output names a file outside `test_globs` | ignored |
| Two tests with the same full name in one file | recorded once (set semantics, as today) |
