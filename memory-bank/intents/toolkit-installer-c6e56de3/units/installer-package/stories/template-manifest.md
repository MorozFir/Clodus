---
id: template-manifest
unit: installer-package
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: installer-package-package-c6e56de3
implemented: true
---

# Story: template-manifest

Requirement: FR-1

## User Story

As the developer, I want a template manifest, so that the set of toolkit files and their target paths is declared once and not hard-coded.

## Acceptance Criteria

- [ ] **AC-1**: The manifest lists every toolkit file with its source path, target path and kind (`managed`, `seed` written only when absent, `overlay-dir` never written).
- [ ] **AC-2**: A build check fails when a manifest source is missing or a managed file of `.specsmd/`, `.claude/agents|skills|commands/` is not listed.
- [ ] **AC-3**: Project-specific files of this repository (intents, bolts, standards contents, `CLAUDE.local.md`) are not in the manifest.
