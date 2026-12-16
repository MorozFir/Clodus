---
id: project-upgrade
unit: project-scope
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: project-scope-project-c6e56de3
implemented: true
---

# Story: project-upgrade

Requirement: FR-4

## User Story

As the developer, I want `clodus upgrade` to update the toolkit files, so that the project gets a new version without losing local changes.

## Acceptance Criteria

- [ ] **AC-1**: A managed file whose hash equals the manifest hash is replaced by the new template; a locally modified one is kept and reported with a diff command.
- [ ] **AC-2**: Files removed from the template set are deleted only when unmodified; the manifest records the new version and hashes.
- [ ] **AC-3**: `--dry-run` prints the plan without changes.
