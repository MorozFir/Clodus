---
id: completion-rule-absolute-path
unit: worker-launch
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T18:39:51.000Z
assigned_bolt: worker-launch-hardening-6d7e2dab
implemented: true
---

# Story: completion-rule-absolute-path

## User Story

**As a** a developer
**I want** the completion script allowed only by an absolute path
**So that** a worker cannot plant a script and run it with `node`

## Acceptance Criteria

- [ ] **Given** a generated profile, **When** it is read, **Then** the `node` rule names an absolute path outside the bolt worktree
- [ ] **Given** a file a worker wrote at the relative path, **When** it runs `node` on it, **Then** the call is denied

## Technical Notes

- Finding f-81713ada19c7. The script of the coordinator root also needs `fs-extra`; set the module path in the rule or the launcher.

## Dependencies

### Requires
- none

### Enables
- none
