---
id: complexity-rubric
unit: model-resolution
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-resolution-core
implemented: true
---

# Story: complexity-rubric

## User Story

**As a** bolt owner
**I want** a deterministic rubric that turns the upstream complexity block and risk flags into `low|medium|high`
**So that** bolt complexity is reproducible and reviewable

Requirement: FR-3

## Acceptance Criteria

- [ ] **Given** each combination of the four scores 1..3 and risk flag sets, **When** the rubric runs, **Then** the level follows design section 4 (table-driven test over all 81 x 8 inputs)
- [ ] **Given** no complexity block, **When** the rubric runs, **Then** the level is `medium` with source `defaulted`
- [ ] **Given** a score outside 1..3, **When** the rubric runs, **Then** it fails naming the field
- [ ] **Given** the bolt `verification-gates-ledger` (3,1,1,2, no risk), **When** the rubric runs, **Then** the level is `medium`; for `verification-gates-review-fixes` (3,2,3,3) it is `high`

## Technical Notes

- Module `src/models/complexity/rubric.ts`; rationale string is generated, not free text.

## Dependencies

### Requires
- tier-effort-scales

### Enables
- complexity-command
- layered-precedence-merge

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Unknown risk flag | validation error |
| Duplicate risk flags | counted once |

## Out of Scope

- Learning thresholds from history
