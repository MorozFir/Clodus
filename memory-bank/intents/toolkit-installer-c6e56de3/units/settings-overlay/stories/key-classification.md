---
id: key-classification
unit: settings-overlay
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: settings-overlay-loader-c6e56de3
implemented: true
---

# Story: key-classification

Requirement: FR-5

## User Story

As the project owner, I want project-only keys protected, so that a personal file cannot change team policy.

## Acceptance Criteria

- [ ] **AC-1**: Every key of the four files is classified `project`, `personal` or `both` in one table.
- [ ] **AC-2**: A `project` key in a personal file is refused with an error that names the file and key.
- [ ] **AC-3**: The table is the source of the key list in the documentation.
