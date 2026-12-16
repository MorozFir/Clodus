---
id: gitignore-block
unit: project-scope
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: project-scope-project-c6e56de3
implemented: true
---

# Story: gitignore-block

Requirement: FR-5

## User Story

As the developer, I want personal and runtime files git-ignored, so that personal settings are never committed.

## Acceptance Criteria

- [ ] **AC-1**: `.gitignore` gets one block between marker lines with `CLAUDE.local.md`, `memory-bank/*.local.yaml`, `.claude/settings.local.json` and the runtime state entries.
- [ ] **AC-2**: A repeated install or upgrade rewrites only the block content; entries outside the block are untouched; no duplicate block is created.
