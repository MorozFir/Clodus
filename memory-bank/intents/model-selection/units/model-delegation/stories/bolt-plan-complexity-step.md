---
id: bolt-plan-complexity-step
unit: model-delegation
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-aidlc-wiring
implemented: true
---

# Story: bolt-plan-complexity-step

## User Story

**As a** bolt owner
**I want** bolt planning to compute and show the complexity level of each bolt
**So that** every planned bolt has a reviewed level before construction

Requirement: FR-3

## Acceptance Criteria

- [ ] **Given** the patched `skills/inception/bolt-plan.md`, **When** a bolt is planned, **Then** the skill runs `aidlc-models complexity --bolt <id>` with risk flags and the bolt summary shows the level
- [ ] **Given** Checkpoint 3, **When** the review is presented, **Then** levels are listed and an override with reason is offered
- [ ] **Given** `bolt-template.md`, **When** it is read, **Then** it contains the `models` block

## Technical Notes

- Patch `model-selection` via `aidlc-sync patch record`.

## Dependencies

### Requires
- complexity-command

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Bolt replanned in construction | `bolt-replan.md` runs the same step |

## Out of Scope

- Changing the upstream complexity factors
