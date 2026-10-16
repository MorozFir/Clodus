---
id: model-discovery-command
unit: model-resolution
intent: model-selection
status: complete
priority: must
created: 2026-10-09T13:40:00.000Z
assigned_bolt: model-resolution-discovery
implemented: true
---

# Story: model-discovery-command

## User Story

**As a** AI-DLC initialization
**I want** `aidlc-models discover --client <id> [--candidates <file>] [--probe] [--personal]`
**So that** the available models are determined at initialization and never hard-coded

Requirement: FR-14

## Acceptance Criteria

- [ ] **Given** a client descriptor with `list_command`, **When** discover runs, **Then** candidates are read from the command output (argument array, 20 s timeout)
- [ ] **Given** a descriptor without `list_command` and a candidate file (id, proposed tier, effort levels, doc URL), **When** discover runs in project mode, **Then** `clients.<id>` of `model-selection.yaml` gets `tiers`, `effort`, `models` with source `docs` and `discovered_at`; other keys of the file are preserved
- [ ] **Given** a candidate id failing `^[A-Za-z0-9._:/@-]+$` or a tier outside the scale, **When** discover runs, **Then** exit 5, nothing written
- [ ] **Given** neither a list command nor a candidate file, **When** discover runs, **Then** exit 5 with a hint to run the `model-setup` skill

## Technical Notes

- Module `src/models/discover/**`; write through the project schema; YAML comments preserved by the `yaml` document API.

## Dependencies

### Requires
- resolve-command

### Enables
- availability-probe
- personal-availability-discovery
- init-model-discovery-step

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Duplicate ids in candidates | deduplicated with a note |
| Model assigned to two tiers | allowed, kept in both lists |

## Out of Scope

- Querying provider APIs with credentials
