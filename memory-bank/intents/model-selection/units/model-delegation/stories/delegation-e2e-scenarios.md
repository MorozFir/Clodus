---
id: delegation-e2e-scenarios
unit: model-delegation
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-executors
implemented: true
---

# Story: delegation-e2e-scenarios

## User Story

**As a** toolkit maintainer
**I want** end-to-end tests of delegation with a stub `orca` and a fixture repository
**So that** the chain from settings to launch arguments is proven

Requirement: FR-8

## Acceptance Criteria

- [ ] **Given** a fixture with project and personal layers and a stub `orca` recording its argv, **When** a stage is delegated with Orca reachable, **Then** the recorded argv equals the expected array
- [ ] **Given** the stub reporting unreachable, **When** the same stage is delegated, **Then** the subagent decision with the native model is returned
- [ ] **Given** a personal file marking the tier's only model unavailable, **When** delegated, **Then** the fallback model is used and noted

## Technical Notes

- Tests in `integrations/specsmd/test/models-e2e/**`.

## Dependencies

### Requires
- orca-worker-launch
- subagent-model-guard-hook

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Stub exits non-zero | delegate reports the failure, no record of completion |

## Out of Scope

- Real provider calls
