---
id: additive-check-name-source
unit: lock-test-names
intent: gate-test-scan-each
status: complete
priority: must
created: 2026-10-09T20:09:24.000Z
assigned_bolt: lock-test-names-runner-list
implemented: true
---

# Story: additive-check-name-source

## User Story

**As a** bolt owner
**I want** the additive check of a new lock epoch to compare names only between the same name source
**So that** switching to runner names does not raise false "test removed" violations

Requirement: FR-5

## Acceptance Criteria

- [ ] **Given** epoch 1 with `names_source: scan` for an unchanged file and a new lock with `names_source: runner`, **When** the additive check runs, **Then** no "test removed" violation is reported for that file and the entry notes the source transition
- [ ] **Given** both epochs with `names_source: runner` and a test removed from the file, **When** the additive check runs, **Then** the "test removed" violation is reported as today
- [ ] **Given** a source transition on a changed file, **When** the additive check runs, **Then** the assertion-count and skip-marker checks still apply

## Technical Notes

- `additiveViolations` in `src/gate/tests/lock.ts`.

## Dependencies

### Requires
- runner-listed-lock-names

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Transition `runner` -> `scan` (list command broke) | names not compared; warning in the lock result |
