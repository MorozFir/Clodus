---
id: shared-secret-rules
unit: commit-scans
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T15:43:38.000Z
assigned_bolt: commit-scans-secrets-6d7e2dab
implemented: true
---

# Story: shared-secret-rules

## User Story

**As a** a maintainer
**I want** one source of secret rules
**So that** Go and TypeScript cannot drift apart

## Acceptance Criteria

- [ ] **Given** the shared fixture set, **When** it runs through the Go and the TypeScript scanner, **Then** both report the same rule ids
- [ ] **Given** a rule added to the source, **When** the tests run, **Then** the rule applies in both languages

## Technical Notes

- Go named groups and `Accept` functions need a portable form; decide in the design stage.

## Dependencies

### Requires
- none

### Enables
- staged-secret-refused
