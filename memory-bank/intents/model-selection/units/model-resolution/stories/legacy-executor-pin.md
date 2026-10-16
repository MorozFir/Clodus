---
id: legacy-executor-pin
unit: model-resolution
intent: model-selection
status: complete
priority: should
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-resolution-cli
implemented: true
---

# Story: legacy-executor-pin

## User Story

**As a** bolt owner
**I want** the informal `executor: <model>` field read as a bolt pin and superseded by `models.pin`
**So that** existing bolts keep their intended model and the field has one meaning

Requirement: FR-12

## Acceptance Criteria

- [ ] **Given** a planned bolt with `executor: opus` and no `models.pin`, **When** a stage is resolved, **Then** it resolves as `models.pin: { model: opus }` with provenance `pin(legacy)`
- [ ] **Given** a bolt with both, **When** a stage is resolved, **Then** `models.pin` wins and doctor warns
- [ ] **Given** completed bolts with `executor`, **When** the migration runs, **Then** they are not rewritten; the reading rule is documented and a maintenance-log entry is added only if a rewrite is requested

## Technical Notes

- Reading rule in `src/models/resolve/pin.ts`.

## Dependencies

### Requires
- layered-precedence-merge

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `executor` value not a known model of the client | pin ignored with a note |

## Out of Scope

- Bulk rewrite of history
