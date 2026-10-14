---
id: go-subtest-owner-ranges
unit: lock-test-names
intent: gate-test-scan-each
status: complete
priority: must
created: 2026-10-11T14:39:30.000Z
assigned_bolt: lock-test-names-go-helpers
implemented: true
---

# Story: go-subtest-owner-ranges

## User Story

**As a** bolt owner
**I want** dynamic Go subtests detected per package and per owning function, and runs without subtests treated as not obtained
**So that** table-driven Go tests are not silently left out of the lock or wrongly marked dynamic

Requirement: FR-2 (follow-up of the findings deferred by bolt `lock-test-names-go-subtests`)

## Acceptance Criteria

- [ ] **Given** a table test whose dynamic `t.Run` lives in a helper of another `_test.go` file or a test utility package, **When** `lock` runs for the go profile, **Then** the test's subtest names come from the runner, or the file falls back to `names_source: scan` with the test counted in `unresolved_titles`; it is never silently locked without its cases (f-40a106b8c693)
- [ ] **Given** a file with literal-only tests and a benchmark, fuzz or example function that calls `b.Run`/`f.Run` with a dynamic name, **When** `lock` runs, **Then** the test functions are not marked dynamic and no extra `go test` run is made for them (f-d17a9d7b82e5)
- [ ] **Given** a dynamic Go test function that the run reports without any subtest (it fails before its table loop), **When** `lock` runs, **Then** its names are treated as not obtained: scan fallback with `unresolved_titles`, or names re-read from the latest green report (f-de18b832064f)
- [ ] **Given** a changed locked Go file that moves from `runner` to `scan` because of a transient run failure, **When** the additive check runs, **Then** the behaviour matches the JavaScript rule of bolt `lock-test-names-unreported-signal` (fail closed, cleared by an amendment) (f-df57836e4436)

## Technical Notes

- Owner ranges: `Test*` functions only; `Benchmark*`, `Fuzz*`, `Example*` bound their own ranges.
- Package scope: helpers are resolved across `_test.go` files of the package; test utility packages may be reported as unresolved instead of resolved.

## Dependencies

### Requires
- go-dynamic-subtest-names

### Enables
- document-lock-test-names

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Helper with a dynamic `t.Run` called from two test functions | both functions treated as dynamic |
| Go not installed | tests skip with a reason, as in `go-dynamic-subtest-names` |
