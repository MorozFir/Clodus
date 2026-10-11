---
id: unreported-locked-tests-signal
unit: lock-test-names
intent: gate-test-scan-each
status: complete
priority: must
created: 2026-10-09T20:09:24.000Z
assigned_bolt: lock-test-names-unreported-signal
implemented: true
---

# Story: unreported-locked-tests-signal

## User Story

**As a** bolt owner
**I want** the green gate to report locked tests that the runner does not report, separately from flaky tests
**So that** a naming mismatch is never mistaken for flakiness

Requirement: FR-4

## Acceptance Criteria

- [ ] **Given** a locked id that no stability rerun reports, **When** `green` runs, **Then** the report lists it under `unreported_tests` with reason `not-in-report` and its `names_source`, and not under `flaky_tests`
- [ ] **Given** unreported ids, **When** the stability step ends, **Then** it fails with a message that names the ids and suggests re-locking or an amendment through the conflict command
- [ ] **Given** a locked test that runs and fails in one of three reruns, **When** `green` runs, **Then** it is listed under `flaky_tests` as today
- [ ] **Given** the green report, **When** it is validated, **Then** `gate-report.schema.json` accepts `unreported_tests` and older reports without it

## Technical Notes

- Stability step in `src/gate/tests/green.ts`; classification class `missing` is the signal.

## Dependencies

### Requires
- runner-listed-lock-names

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| The rerun produced no report at all | existing behaviour: all ids flaky, problem recorded |
