---
id: doctor-fix
unit: doctor
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: doctor-checks-c6e56de3
implemented: true
---

# Story: doctor-fix

Requirement: FR-7

## User Story

As a developer, I want `clodus doctor --fix`, so that unprivileged problems are repaired in one step.

## Acceptance Criteria

- [ ] **AC-1**: `--fix` runs the repairs that need no privilege (reinstall tools, rewrite unmodified managed files, rewrite the `.gitignore` block) and re-runs the checks.
- [ ] **AC-2**: Privileged repairs and locally modified files are only reported.
