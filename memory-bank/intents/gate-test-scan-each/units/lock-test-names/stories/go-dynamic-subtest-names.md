---
id: go-dynamic-subtest-names
unit: lock-test-names
intent: gate-test-scan-each
status: complete
priority: must
created: 2026-10-09T20:09:24.000Z
assigned_bolt: lock-test-names-go-subtests
implemented: true
---

# Story: go-dynamic-subtest-names

## User Story

**As a** bolt owner
**I want** Go subtests created with a non-literal `t.Run` name to be locked with the names `go test` reports
**So that** table-driven Go tests are covered by the stability step

Requirement: FR-2

## Acceptance Criteria

- [ ] **Given** a Go test file with `for _, tc := range cases { t.Run(tc.name, func(t *testing.T) { ... }) }`, **When** `lock` runs for the go profile, **Then** the locked names contain `TestX/<case_name>` for every case, spaces replaced by `_`, matching `go test -json` output
- [ ] **Given** the subtest names cannot be obtained (package does not build, run fails), **When** `lock` runs, **Then** the file falls back to `names_source: scan` with `unresolved_titles` counting the dynamic `t.Run` calls
- [ ] **Given** literal `t.Run("name", ...)` calls only, **When** `lock` runs, **Then** names are unchanged compared with the static scanner

## Technical Notes

- `go test -list` lists top-level tests only; subtest names come from a `go test -json -run '^TestX$'` run of the functions that contain dynamic `t.Run`, or from the latest red/green report that ran them (decided in the plan of the bolt).
- Fixtures under `integrations/specsmd/testdata/`; tests skip when `go` is not installed, with a reason.

## Dependencies

### Requires
- runner-listed-lock-names

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Nested dynamic `t.Run` inside a literal `t.Run` | full path `TestX/literal/<case>` |
