---
id: built-in-stage-catalogue
unit: model-config
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-config-catalog
implemented: true
---

# Story: built-in-stage-catalogue

## User Story

**As a** toolkit maintainer
**I want** a built-in catalogue `.specsmd/aidlc/model-catalog.yaml` of AI-DLC stage keys with default tier, complexity mapping, effort and the interactive flag, plus capability descriptors of the `claude-code` and `codex` clients (no model ids)
**So that** built-in stages have fixed defaults and other work is tiered by complexity

Requirement: FR-2

## Acceptance Criteria

- [ ] **Given** the catalogue, **When** it is validated, **Then** every entry has either `tier` or a complete `by_complexity` map, and every profile passes FR-1 validation
- [ ] **Given** the catalogue with no project or personal layer and complexity `medium`, **When** the six `verify.*` roles are resolved without discovered models, **Then** they resolve to their definition frontmatter (`opus` x5, `sonnet` for the implementer) with source `definition`
- [ ] **Given** the overlay list of `vendor/specsmd/UPSTREAM.yaml`, **When** `aidlc-sync verify` runs, **Then** it passes with the catalogue as an overlay file
- [ ] **Given** the catalogue and `src/**`, **When** the no-hard-coded-ids test runs with the fixture discovery ids, **Then** none of them occurs

## Technical Notes

- Default table: design section 3 (reviewed at CP3).

## Dependencies

### Requires
- client-profiles

### Enables
- catalogue-coverage-check
- layered-precedence-merge

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| A stage key not in the `<phase>.<scope>.<stage>` form | validation error |
| A `by_complexity` map missing `high` | validation error |

## Out of Scope

- Stages of non-AI-DLC agents
