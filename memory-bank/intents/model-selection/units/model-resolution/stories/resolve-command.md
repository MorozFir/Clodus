---
id: resolve-command
unit: model-resolution
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-resolution-cli
implemented: true
---

# Story: resolve-command

## User Story

**As a** AI-DLC orchestrator
**I want** `aidlc-models resolve --stage <key> [--bolt <id>] [--client <id>] --json`
**So that** I get the exact client, model and effort before a delegation

Requirement: FR-6

## Acceptance Criteria

- [ ] **Given** valid layers, **When** resolve runs, **Then** stdout is one JSON object with `client, model, effort, tier, complexity, provenance, notes`, keys sorted
- [ ] **Given** an unknown stage key, **When** resolve runs, **Then** exit 5 naming the key and listing close matches
- [ ] **Given** a configuration error in any layer, **When** resolve runs, **Then** exit 5 naming the file and key path
- [ ] **Given** a developer machine, **When** resolve runs 20 times, **Then** p95 wall time is below 500 ms

## Technical Notes

- Launcher `bin/aidlc-models`; entry `src/bin/aidlc-models.ts`; argument parsing via `src/shared/cli.ts`.

## Dependencies

### Requires
- unavailable-model-fallback
- bolt-assignment-freeze

### Enables
- model-discovery-command
- executor-selection
- doctor-command

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `--bolt` of a missing bolt | exit 5 |
| No `--json` | human-readable table |

## Out of Scope

- Interactive selection
