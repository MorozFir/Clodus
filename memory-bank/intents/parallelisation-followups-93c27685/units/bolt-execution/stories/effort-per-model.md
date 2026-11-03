---
id: effort-per-model
unit: bolt-execution
intent: parallelisation-followups-93c27685
status: complete
priority: should
created: 2026-10-30T15:00:00.000Z
assigned_bolt: bolt-execution-effort-93c27685
implemented: true
---

# Story: effort-per-model

## User Story

**As a** coordinator resolving a model
**I want** effort support decided from the effort levels of the resolved model
**So that** an unsupported effort is replaced by the nearest supported one with a note

## Acceptance Criteria

- [ ] **Given** an effort unsupported by the resolved model, **When** `aidlc-models resolve` runs, **Then** the nearest supported effort of that model is used with a note
- [ ] **Given** an error row, **When** shown, **Then** the replacement note is visible
- [ ] **Given** the orphan exemption check, **When** it runs, **Then** it is not stale (f-b593735701bd, f-b618f51a0048, f-d26d01b64b6f settled)

## Technical Notes

- Triage against the code of the topic branch first.

## Dependencies

### Requires
- none

### Enables
- none
