---
id: unavailable-model-fallback
unit: model-resolution
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-resolution-core
implemented: true
---

# Story: unavailable-model-fallback

## User Story

**As a** developer without access to some models
**I want** a valid model from another tier, or an explicit refusal, when none of my tier's candidates is available
**So that** I never start a stage on a model I cannot use

Requirement: FR-7

## Acceptance Criteria

- [ ] **Given** policy `nearest-higher` and no available candidate in `standard`, **When** resolved, **Then** the first available candidate of `deep` is chosen if within `max_tier`, with note `fallback: standard -> deep`
- [ ] **Given** policy `nearest-lower`, **When** resolved, **Then** the walk goes down within `min_tier`
- [ ] **Given** policy `fail` or no tier possible within bounds, **When** resolved, **Then** exit 3 with a message naming the stage, the tier and the unavailable models
- [ ] **Given** any policy, **When** the resolved model is checked, **Then** it is never in the person's `unavailable_models` nor outside `available_models`

## Technical Notes

- Module `src/models/resolve/availability.ts`; property test for the last criterion.

## Dependencies

### Requires
- constraint-clamping

### Enables
- resolve-command

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Profile tier marked unsupported | treated as empty |
| `available_models: []` | every stage fails with exit 3 |

## Out of Scope

- Automatic tier escalation after failed attempts
