---
id: verification-loop-role-models
unit: model-delegation
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-aidlc-wiring
implemented: true
---

# Story: verification-loop-role-models

## User Story

**As a** bolt owner
**I want** the tdd-verified bolt type to spawn each role with its resolved model and effort and record each run
**So that** verification roles follow project and personal rules instead of fixed frontmatter

Requirement: FR-8

## Acceptance Criteria

- [ ] **Given** the updated overlay `tdd-verified-construction-bolt.md`, **When** a role is spawned, **Then** the spawn passes `model` and `effort` from the frozen assignment
- [ ] **Given** the `model:` frontmatter of `aidlc-*` roles, **When** it is read, **Then** it is kept as the fallback equal to the catalogue at `medium`
- [ ] **Given** each role run, **When** it ends, **Then** a run record exists

## Technical Notes

- Overlay update; `aidlc-sync verify` passes.

## Dependencies

### Requires
- subagent-model-guard-hook
- bolt-assignment-freeze

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Orca reachable | roles still spawn as subagents unless personal `executor: orca` |

## Out of Scope

- Changing role prompts
