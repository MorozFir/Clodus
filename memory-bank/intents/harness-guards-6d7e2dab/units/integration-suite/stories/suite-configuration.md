---
id: suite-configuration
unit: integration-suite
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T15:43:38.000Z
assigned_bolt: integration-suite-run-6d7e2dab
implemented: true
---

# Story: suite-configuration

## User Story

**As a** a project maintainer
**I want** the suite configured as argument arrays
**So that** each project defines its own checks

## Acceptance Criteria

- [ ] **Given** no configuration, **When** the suite is resolved, **Then** it is `make check` and `npm run check`
- [ ] **Given** the default suite, **When** it runs, **Then** the module `bench/search` is tested
- [ ] **Given** an invalid value, **When** the configuration loads, **Then** it fails with the JSON path

## Technical Notes

- Add a `bench/search` run to `make check` or to the default list.

## Dependencies

### Requires
- none

### Enables
- suite-after-integrate
