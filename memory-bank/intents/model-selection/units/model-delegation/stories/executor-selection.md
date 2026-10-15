---
id: executor-selection
unit: model-delegation
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-executors
implemented: true
---

# Story: executor-selection

## User Story

**As a** AI-DLC orchestrator
**I want** the executor of a delegated stage chosen as Orca worker, native subagent or session
**So that** work runs through Orca when it is available and the stage's model can actually be applied

Requirement: FR-8

## Acceptance Criteria

- [ ] **Given** personal `executor: auto`, `orca status --json` reachable and `orca worktree current --json` resolving, **When** a stage is delegated, **Then** the executor is `orca`
- [ ] **Given** Orca not reachable, **When** a stage is delegated, **Then** the executor is `subagent` if the client profile has `subagent` and the model matches `native_model_pattern`, else exit 3 with a message
- [ ] **Given** an interactive stage, **When** it is delegated, **Then** the executor is `session` and the output is a recommendation
- [ ] **Given** `--session-model` equal to the resolved model, **When** a non-interactive stage is delegated, **Then** the executor is `session`

## Technical Notes

- Module `src/models/delegate/executor.ts`; `orca` called with argument arrays and a 5 s timeout.

## Dependencies

### Requires
- resolve-command

### Enables
- orca-worker-launch
- subagent-model-guard-hook

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `orca` binary missing | treated as unreachable |
| `orca status` times out | unreachable, note recorded |

## Out of Scope

- Remote Orca environments
