---
id: red-gate-failure-classification
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-test-gates
implemented: true
---

# Story: red-gate-failure-classification

## User Story

**As a** orchestrating construction session
**I want** `red` to run planned (or finding-linked) tests and prove each fails for an accepted reason
**So that** tests are known to exercise missing behavior before any implementation exists

## Acceptance Criteria

- [ ] **Given** `go test -json` output fixtures, **When** results are classified, **Then** classes `assertion`, `not-implemented`, `passed`, `build`, `import`, `panic`, `timeout`, `missing` match design 4.12 for each fixture
- [ ] **Given** vitest JSON fixtures, **When** results are classified, **Then** the same classes are produced, including suite errors with no tests as `build`/`import`
- [ ] **Given** all planned tests failing with `assertion` or `not-implemented` and every criterion mapped or `manual`, **When** red runs, **Then** it exits 0 and writes `gates/red-<round>-<attempt>.json`
- [ ] **Given** one planned test passing, **When** red runs, **Then** it exits 3 listing the test
- [ ] **Given** `--findings` mode, **When** a finding-linked test passes against current code, **Then** the report marks the finding `not-reproduced` and red does not fail for it

## Technical Notes

- Traceability input: the `aidlc-traceability` fenced block of `vc-02-test-plan.md` (format fixed in design 4.5; templates in stage-artifact-templates).
- Sentinel names from profile.

## Dependencies

### Requires
- verification-config-profiles

### Enables
- test-lock-and-tamper-check
- loop-state-and-phases

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Planned test id absent from report | class `missing`, gate fails |
| Test panics with the sentinel inside a goroutine | classified `not-implemented` if sentinel text present, else `panic` |
| Test command itself cannot start | exit 5 |
| Duplicate test names across packages | ids are package-qualified |

## Out of Scope

- Running tests for languages other than Go/TS
