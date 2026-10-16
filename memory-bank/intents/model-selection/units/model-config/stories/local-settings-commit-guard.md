---
id: local-settings-commit-guard
unit: model-config
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-config-schema
implemented: true
---

# Story: local-settings-commit-guard

## User Story

**As a** developer
**I want** the personal settings file to stay out of git
**So that** personal choices and availability are never committed by accident

Requirement: FR-5

## Acceptance Criteria

- [ ] **Given** a fresh clone, **When** `git check-ignore memory-bank/model-selection.local.yaml` runs, **Then** the path is ignored
- [ ] **Given** a Bash command `git add memory-bank/model-selection.local.yaml` or `git add -f` of it, **When** the pre-tool-use guard evaluates it, **Then** the command is denied with a reason naming the file
- [ ] **Given** `git add -A` while the file exists and is ignored, **When** the guard evaluates it, **Then** the command is allowed (git ignores the file)

## Technical Notes

- Rule added to `src/hook/bash-rules.ts`; `.gitignore` entry.

## Dependencies

### Requires
- personal-settings-file

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Path given relative to a subdirectory | normalized and denied |
| `git add .` with `-f` | denied |

## Out of Scope

- Scanning history for previously committed files
