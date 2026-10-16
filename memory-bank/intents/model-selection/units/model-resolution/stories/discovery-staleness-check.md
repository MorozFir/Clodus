---
id: discovery-staleness-check
unit: model-resolution
intent: model-selection
status: complete
priority: should
created: 2026-10-09T13:40:00.000Z
assigned_bolt: model-resolution-discovery
implemented: true
---

# Story: discovery-staleness-check

## User Story

**As a** project maintainer
**I want** `doctor` to warn about stale discovery and unknown models
**So that** retired or renamed models are detected before a delegation fails

Requirement: FR-14

## Acceptance Criteria

- [ ] **Given** `discovered_at` older than `discovery.max_age_days`, **When** doctor runs, **Then** a warning names the client and the age
- [ ] **Given** a run record whose launch failed with an unknown-model error, **When** doctor runs, **Then** a warning names the model and suggests `model-setup`
- [ ] **Given** no `discovered_at` for the default client, **When** doctor runs, **Then** a warning says discovery has not been run

## Technical Notes

- Design: `design.md` section 2.5.

## Dependencies

### Requires
- model-discovery-command

### Enables
- None

## Out of Scope

- Automatic re-discovery
