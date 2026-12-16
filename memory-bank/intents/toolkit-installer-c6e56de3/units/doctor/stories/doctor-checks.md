---
id: doctor-checks
unit: doctor
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: doctor-checks-c6e56de3
implemented: true
---

# Story: doctor-checks

Requirement: FR-7

## User Story

As a developer, I want `clodus doctor`, so that I see what is missing or broken in my installation.

## Acceptance Criteria

- [ ] **AC-1**: Checks: system tools on PATH and versions against the system record, `clodus` binary, MCP registration, project manifest version and hashes, hooks in `.claude/settings.json`, `.gitignore` block, validity of project and personal settings.
- [ ] **AC-2**: Each failed check prints its id, the cause and a repair command; exit code 0 only when all pass; `--json` prints the same as one object.
