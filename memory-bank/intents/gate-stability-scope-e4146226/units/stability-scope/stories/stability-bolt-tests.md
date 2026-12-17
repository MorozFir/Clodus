---
id: stability-bolt-tests
unit: stability-scope
intent: gate-stability-scope-e4146226
status: complete
priority: must
created: 2026-10-14T13:48:21.000Z
assigned_bolt: stability-scope-bolt-tests-e4146226
implemented: true
---

# Story: stability-bolt-tests

## User Story

**As a** bolt owner
**I want** the stability step to rerun only the tests of my bolt
**So that** a merge of the base branch does not turn the step into a rerun of the whole suite

Requirement: FR-1

## Acceptance Criteria

- [ ] **Given** a plan with criteria, property and extension tests and a lock that holds them plus other tests of changed files, **When** green runs the stability step, **Then** the rerun selection holds exactly the locked planned and extension ids
- [ ] **Given** a planned id that is not in the lock, **When** the step runs, **Then** the id is not selected and does not appear in `flaky_tests` or `unreported_tests`
- [ ] **Given** no traceability block or no locked bolt test, **When** the step runs, **Then** it is `n/a` with reason `no bolt tests`
- [ ] **Given** selected ids that fail in one rerun or are absent from every rerun report, **When** the step runs, **Then** they are classed flaky or unreported as before

## Dependencies

### Requires
- None

### Enables
- document-stability-scope
