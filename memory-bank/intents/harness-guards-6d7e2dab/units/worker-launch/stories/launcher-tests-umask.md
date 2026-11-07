---
id: launcher-tests-umask
unit: worker-launch
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T18:39:51.000Z
assigned_bolt: worker-launch-hardening-6d7e2dab
implemented: true
---

# Story: launcher-tests-umask

## User Story

**As a** a developer
**I want** launcher tests independent of the umask
**So that** a checkout under `umask 002` is green

## Acceptance Criteria

- [ ] **Given** a worktree created under `umask 002`, **When** the launcher tests run, **Then** they pass
- [ ] **Given** a launcher without the executable bit, **When** the tests run, **Then** they fail

## Technical Notes

- `src/models/cli/launcher.test.ts`, `src/shared/launchers.test.ts`.

## Dependencies

### Requires
- none

### Enables
- none
