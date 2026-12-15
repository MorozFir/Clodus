---
id: personal-path-refused
unit: commit-scans
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T15:43:38.000Z
assigned_bolt: commit-scans-content-6d7e2dab
implemented: true
---

# Story: personal-path-refused

## User Story

**As a** a developer
**I want** personal paths refused in public files
**So that** machine details do not leak

## Acceptance Criteria

- [ ] **Given** an added `/home/<name>`, `/Users/<name>` or `C:\Users\<name>` in a scoped path, **When** `git commit` runs, **Then** it is refused
- [ ] **Given** an obvious placeholder, **When** `git commit` runs, **Then** it passes
- [ ] **Given** a path under `memory-bank/`, **When** `git commit` runs, **Then** it passes

## Technical Notes

- none

## Dependencies

### Requires
- staged-secret-refused

### Enables
- none
