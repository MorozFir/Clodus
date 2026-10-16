---
id: tier-effort-scales
unit: model-config
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-config-schema
implemented: true
---

# Story: tier-effort-scales

## User Story

**As a** toolkit maintainer
**I want** ordered tier, effort and complexity scales with comparison helpers
**So that** every layer and the resolver use one definition of order

Requirement: FR-1

## Acceptance Criteria

- [ ] **Given** the scales `fast < standard < deep`, `low < medium < high < max`, `low < medium < high`, **When** a value is compared or stepped up/down, **Then** the result follows the order and stepping beyond an end returns `null`
- [ ] **Given** an unknown tier or effort in any configuration file, **When** the file is validated, **Then** validation fails naming the file, the key path and the allowed values
- [ ] **Given** any pair of tiers, **When** `compare` is called twice with swapped arguments, **Then** the results are opposite (property test)

## Technical Notes

- Module `src/models/config/scales.ts`; property tests with fast-check.

## Dependencies

### Requires
- None

### Enables
- client-profiles
- complexity-rubric

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Tier given in another case (`Deep`) | rejected; values are lower-case |
| Empty string | rejected |

## Out of Scope

- Numeric scores of tiers
