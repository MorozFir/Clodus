---
id: invisible-unicode-refused
unit: commit-scans
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T15:43:38.000Z
assigned_bolt: commit-scans-content-6d7e2dab
implemented: true
---

# Story: invisible-unicode-refused

## User Story

**As a** a developer
**I want** hidden characters refused in agent files
**So that** text a human cannot see does not steer an agent

## Acceptance Criteria

- [ ] **Given** an added line with a bidirectional control or a zero-width character in a scoped path, **When** `git commit` runs, **Then** it is refused with file, line and code point
- [ ] **Given** Cyrillic or ordinary Unicode text, **When** `git commit` runs, **Then** it passes
- [ ] **Given** such a character outside the scope, **When** `git commit` runs, **Then** it passes

## Technical Notes

- none

## Dependencies

### Requires
- staged-secret-refused

### Enables
- none
