---
id: layered-precedence-merge
unit: model-resolution
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-resolution-core
implemented: true
---

# Story: layered-precedence-merge

## User Story

**As a** developer
**I want** tier, effort and model merged from catalogue, project, bolt pin and personal layers with per-field provenance
**So that** the effective assignment is predictable and explainable

Requirement: FR-6

## Acceptance Criteria

- [ ] **Given** each pair of layers setting the same field, **When** the stage is resolved, **Then** the higher layer wins (personal > bolt pin > project > catalogue) and provenance names it
- [ ] **Given** a stage with `by_complexity` in the catalogue and a fixed `tier` in the project layer, **When** it is resolved for each level, **Then** the project tier applies for every level
- [ ] **Given** no layer sets effort for the stage, **When** it is resolved, **Then** effort comes from personal `tiers.<tier>.effort`, else `tier_effort`
- [ ] **Given** no discovered models for the client, **When** a `verify.*` role is resolved, **Then** the model of its role definition frontmatter is returned with source `definition`; for other stages exit 3 with "run model discovery (model-setup)"
- [ ] **Given** the same inputs twice, **When** resolution output is serialized, **Then** the bytes are identical

## Technical Notes

- Module `src/models/resolve/merge.ts`.

## Dependencies

### Requires
- project-rules-file
- personal-settings-file
- built-in-stage-catalogue
- complexity-rubric

### Enables
- constraint-clamping

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Personal stage key unknown | validation error from model-config |
| Pin limited to `stages` list | applies only to those stages |

## Out of Scope

- Per-file glob rules
