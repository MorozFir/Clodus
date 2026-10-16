---
id: construction-stage-delegation
unit: model-delegation
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-aidlc-wiring
implemented: true
---

# Story: construction-stage-delegation

## User Story

**As a** bolt owner
**I want** construction to freeze the assignment at bolt start and run each stage on its resolved executor
**So that** stages of simple, ddd and spike bolts run at the tier set for them

Requirement: FR-8

## Acceptance Criteria

- [ ] **Given** the patched `skills/construction/bolt-start.md`, **When** a bolt starts, **Then** `aidlc-models freeze --bolt` runs before stage 1
- [ ] **Given** a non-interactive stage, **When** it runs, **Then** the skill calls `delegate`, runs the stage on the returned executor, then `record`
- [ ] **Given** a stage checkpoint, **When** it is reached, **Then** the checkpoint stays in the main session

## Technical Notes

- Patch `model-selection`.

## Dependencies

### Requires
- bolt-assignment-freeze
- orca-worker-launch

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Delegation fails with exit 3 | the skill stops and shows the message; no silent fallback |

## Out of Scope

- Parallel stages
