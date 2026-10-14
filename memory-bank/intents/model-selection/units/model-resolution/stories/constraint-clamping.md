---
id: constraint-clamping
unit: model-resolution
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-resolution-core
implemented: true
---

# Story: constraint-clamping

## User Story

**As a** project maintainer
**I want** project constraints applied after the merge so that personal settings cannot bypass them
**So that** minimum quality and forbidden models are guaranteed

Requirement: FR-6

## Acceptance Criteria

- [ ] **Given** a personal tier below `min_tier`, **When** the stage is resolved, **Then** the tier is clamped to `min_tier` and a note `clamped: <from> -> <to> (min_tier)` is output
- [ ] **Given** a model in `forbidden_models` set explicitly by a pin or personal stage, **When** the stage is resolved, **Then** the explicit model is dropped with a note and the tier's candidates are used
- [ ] **Given** `allowed_models` set, **When** candidates are computed, **Then** only allowed models remain

## Technical Notes

- Module `src/models/resolve/constraints.ts`.

## Dependencies

### Requires
- layered-precedence-merge

### Enables
- unavailable-model-fallback

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `min_tier` equal to `max_tier` | tier forced |
| All candidates forbidden | falls to unavailable-model-fallback |

## Out of Scope

- Per-person constraints
