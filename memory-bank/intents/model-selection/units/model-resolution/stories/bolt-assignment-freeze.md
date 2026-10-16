---
id: bolt-assignment-freeze
unit: model-resolution
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-resolution-core
implemented: true
---

# Story: bolt-assignment-freeze

## User Story

**As a** bolt owner
**I want** the assignment of every stage of a bolt frozen at bolt start
**So that** editing settings during a bolt does not change the bolt in progress

Requirement: FR-6

## Acceptance Criteria

- [ ] **Given** a planned bolt of each type, **When** `freeze` runs, **Then** `models/assignment.json` lists every stage of the bolt type (and `verify.*` for tdd-verified) with full resolution output
- [ ] **Given** a frozen bolt and changed project or personal settings, **When** a stage is resolved with `--bolt`, **Then** the frozen entry is returned with source `frozen`
- [ ] **Given** a frozen bolt, **When** `freeze` runs again without `--force`, **Then** it exits 5 without changing the file

## Technical Notes

- Atomic write via `src/shared/fs-atomic.ts`; schema `aidlc-model-assignment/v1`.

## Dependencies

### Requires
- unavailable-model-fallback

### Enables
- resolve-command
- construction-stage-delegation

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Freeze fails for one stage | nothing is written; exit 3 lists the stage |

## Out of Scope

- Partial re-freeze of one stage
