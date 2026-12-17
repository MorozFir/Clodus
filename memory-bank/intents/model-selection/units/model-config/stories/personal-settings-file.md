---
id: personal-settings-file
unit: model-config
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-config-schema
implemented: true
---

# Story: personal-settings-file

## User Story

**As a** developer
**I want** a git-ignored `memory-bank/model-selection.local.yaml` with my client, executor, available/unavailable models and personal overrides
**So that** I can use the models I have access to without changing project rules

Requirement: FR-5

## Acceptance Criteria

- [ ] **Given** the example of design 2.4, **When** it is loaded, **Then** it validates and returns typed personal settings
- [ ] **Given** a project-only key (`constraints`, `prices`, `on_unavailable`, `default_client`), **When** the file is validated, **Then** validation fails naming the key
- [ ] **Given** a key matching `/(key|token|secret|password)/i` at any depth, **When** the file is validated, **Then** validation fails without echoing the value
- [ ] **Given** both `available_models` and `unavailable_models` contain the same id, **When** the file is validated, **Then** validation fails naming the id

## Technical Notes

- Schema `src/schema/models-local.schema.json`; loader `src/models/config/personal.ts`.

## Dependencies

### Requires
- client-profiles

### Enables
- layered-precedence-merge
- local-settings-commit-guard

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| File missing | empty personal settings |
| `executor` value outside `auto|orca|subagent` | validation error |

## Out of Scope

- Storing provider credentials
