---
id: personal-availability-discovery
unit: model-resolution
intent: model-selection
status: complete
priority: must
created: 2026-10-09T13:40:00.000Z
assigned_bolt: model-resolution-discovery
implemented: true
---

# Story: personal-availability-discovery

## User Story

**As a** developer without access to some models
**I want** `discover --personal --probe` to write my available and unavailable models into my local file
**So that** resolution avoids models I cannot use without editing files by hand

Requirement: FR-14

## Acceptance Criteria

- [ ] **Given** probe results, **When** discover runs with `--personal`, **Then** `available_models` and `unavailable_models` of `model-selection.local.yaml` are updated for that client; other keys are preserved
- [ ] **Given** `--personal` without probe, **When** discover runs, **Then** exit 5: personal availability needs a probe or explicit `--available` list
- [ ] **Given** the local file missing, **When** discover runs with `--personal`, **Then** it is created with schema `aidlc-models-local/v1`

## Technical Notes

- Design: `design.md` section 2.5.

## Dependencies

### Requires
- availability-probe

### Enables
- init-model-discovery-step

## Out of Scope

- Sharing availability between developers
