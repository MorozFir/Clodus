---
id: local-overlay-loader
unit: settings-overlay
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: settings-overlay-loader-c6e56de3
implemented: true
---

# Story: local-overlay-loader

Requirement: FR-5

## User Story

As a developer, I want my personal file to override project keys, so that I can set my own preferences without changing committed files.

## Acceptance Criteria

- [ ] **AC-1**: For `git.yaml`, `execution.yaml` and the autonomy settings file a `<name>.local.yaml` next to it overrides its keys (maps merged per key, scalars and lists replaced); an absent personal file changes nothing.
- [ ] **AC-2**: `model-selection.local.yaml` keeps its current behavior.
- [ ] **AC-3**: An invalid personal file is reported with its path and the tools exit with the existing configuration error code.
