---
id: init-model-discovery-step
unit: model-delegation
intent: model-selection
status: complete
priority: must
created: 2026-10-09T13:40:00.000Z
assigned_bolt: model-delegation-aidlc-wiring
implemented: true
---

# Story: init-model-discovery-step

## User Story

**As a** developer initializing AI-DLC
**I want** a model discovery step in `project-init`, a re-runnable `model-setup` skill and a personal discovery offer on first activation
**So that** available models are set up when AI-DLC is initialized and refreshed when they change

Requirement: FR-14

## Acceptance Criteria

- [ ] **Given** the patched `skills/master/project-init.md`, **When** a project is initialized, **Then** the step asks which clients the team uses, compiles a candidate file from each client's current official model documentation, shows proposed tiers and effort levels for confirmation, optionally probes, and runs `aidlc-models discover`
- [ ] **Given** an initialized project, **When** `model-setup` is selected in the master agent, **Then** the same step runs and updates `clients.<id>`
- [ ] **Given** no `model-selection.local.yaml`, **When** the master agent is activated, **Then** personal discovery (`discover --personal --probe`) is offered once
- [ ] **Given** the overlay list, **When** `aidlc-sync verify` runs, **Then** it passes with the new skill

## Technical Notes

- Patch `model-selection`; overlay `skills/master/model-setup.md`.

## Dependencies

### Requires
- model-discovery-command
- personal-availability-discovery

### Enables
- project-model-rules-wiring

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Offline machine | candidate file entered manually by the developer |

## Out of Scope

- Discovery for clients the team does not use
