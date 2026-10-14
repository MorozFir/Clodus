---
id: doctor-command
unit: model-resolution
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-resolution-cli
implemented: true
---

# Story: doctor-command

## User Story

**As a** developer
**I want** `aidlc-models doctor [--client]` printing the effective table of every built-in stage and complexity level
**So that** I see what will run before starting work and spot broken settings

Requirement: FR-11

## Acceptance Criteria

- [ ] **Given** valid layers, **When** doctor runs, **Then** it prints stage x level with tier, model, effort and deciding layer, and exits 0
- [ ] **Given** a stage that resolves through a fallback, **When** doctor runs, **Then** the row is flagged and the exit code stays 0
- [ ] **Given** a stage that cannot resolve, **When** doctor runs, **Then** the row is flagged and the exit code is 3
- [ ] **Given** a planned bolt with legacy `executor` or a profile tier with no candidates, **When** doctor runs, **Then** a warning lists it

## Technical Notes

- Module `src/models/cli/doctor.ts`.

## Dependencies

### Requires
- resolve-command

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| No layers at all | catalogue-only table, exit 0 |

## Out of Scope

- Fixing settings automatically
