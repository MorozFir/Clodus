---
id: install-git-hooks
unit: git-guards
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-guards-repo-hooks-87d7fac1
implemented: true
---

# Story: install-git-hooks

## User Story

**As a** developer
**I want** `aidlc-git hooks install|uninstall|status`
**So that** installation is explicit and reversible

## Acceptance Criteria

- [ ] **Given** no `core.hooksPath`, **When** `hooks install` runs, **Then** `core.hooksPath` = `integrations/specsmd/githooks`
- [ ] **Given** another `core.hooksPath` already set, **When** it runs, **Then** exit 3 naming it; nothing changed
- [ ] **Given** `hooks uninstall`, **When** it runs, **Then** the setting is removed only if it points to our directory
- [ ] **Given** a fresh clone, **When** nothing is run, **Then** no hook is active

## Requirements

- FR-17

## Technical Notes

- None

## Dependencies

### Requires
- repository-git-hooks

### Enables
- None
