---
id: check-config-protected
unit: tool-guards
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T15:43:38.000Z
assigned_bolt: tool-guards-config-protection-6d7e2dab
implemented: true
---

# Story: check-config-protected

## User Story

**As a** a developer
**I want** role runs unable to weaken linters
**So that** a check cannot be made to pass by editing it

## Acceptance Criteria

- [ ] **Given** a worker or role run, **When** it writes `.golangci.yml`, ESLint configuration or `tsconfig*.json` outside `owned_paths`, **Then** the write is denied
- [ ] **Given** a bolt that lists the path in `owned_paths`, **When** it writes the file, **Then** the write passes
- [ ] **Given** a bolt branch with such a change outside `owned_paths`, **When** `aidlc-git integrate` runs, **Then** it refuses
- [ ] **Given** such changes on the topic branch, **When** `aidlc-git intent finish` runs, **Then** the MR description lists them

## Technical Notes

- `vitest.config.*` stays under the test lock.

## Dependencies

### Requires
- none

### Enables
- none
