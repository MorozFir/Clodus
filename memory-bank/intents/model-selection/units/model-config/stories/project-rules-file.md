---
id: project-rules-file
unit: model-config
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-config-schema
implemented: true
---

# Story: project-rules-file

## User Story

**As a** project maintainer
**I want** a committed `memory-bank/model-selection.yaml` (`aidlc-models/v1`) with client overrides, stage overrides, constraints, unavailable-model policy and prices
**So that** the team shares one set of model rules

Requirement: FR-4

## Acceptance Criteria

- [ ] **Given** the example of design 2.3, **When** it is loaded, **Then** it validates and returns a typed rule set
- [ ] **Given** the file is missing, **When** rules are loaded, **Then** an empty rule set is returned without error
- [ ] **Given** an unknown stage key under `stages` or `constraints.stages`, **When** the file is validated, **Then** validation fails naming the key; the catalogue is the source of known keys
- [ ] **Given** `min_tier` greater than `max_tier` for a stage, **When** the file is validated, **Then** validation fails naming the stage
- [ ] **Given** a negative price, **When** the file is validated, **Then** validation fails

## Technical Notes

- Schema `src/schema/models-project.schema.json`; loader in `src/models/config/project.ts`.

## Dependencies

### Requires
- client-profiles

### Enables
- layered-precedence-merge
- constraint-clamping

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| YAML syntax error | exit 5 with line and column |
| `on_unavailable` other than the three values | validation error |

## Out of Scope

- Remote or inherited configuration
