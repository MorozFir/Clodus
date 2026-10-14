---
id: client-profiles
unit: model-config
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-config-schema
implemented: true
---

# Story: client-profiles

## User Story

**As a** project maintainer
**I want** client capability descriptors in the catalogue and client profiles in the project rules that map each tier to ordered candidate models and abstract effort to client effort values
**So that** the same rules work for Claude Code, Codex CLI and other Orca clients

Requirement: FR-1

## Acceptance Criteria

- [ ] **Given** a profile with `tiers.<tier>.models` lists and an `effort` map, **When** it is validated, **Then** it passes when every tier has candidates or is marked `unsupported: true`
- [ ] **Given** a profile without an `effort` map, **When** effort is mapped, **Then** the mapped effort is `null` (unsupported)
- [ ] **Given** a model id with characters outside `^[A-Za-z0-9._:/@-]+$`, **When** the profile is validated, **Then** validation fails naming the id
- [ ] **Given** a catalogue descriptor with a `models`, `tiers` or `effort` key, **When** the catalogue is validated, **Then** validation fails: model data is only allowed in project and personal layers
- [ ] **Given** a catalogue descriptor and a discovered project profile with a partial personal override of one tier, **When** profiles are merged, **Then** only that tier's list is replaced; other fields come from the catalogue

## Technical Notes

- Descriptor fields: `executor_kinds`, `orca_agent`, `native_model_kind`, `list_command`, `probe_command` (design 2.2). Profile fields: `discovered_at`, `tiers`, `effort`, `models` (design 2.3).

## Dependencies

### Requires
- tier-effort-scales

### Enables
- project-rules-file
- personal-settings-file

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Duplicate model in one tier list | validation error |
| Same model in two tiers | allowed |

## Out of Scope

- Discovery of models from provider APIs
