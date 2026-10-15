---
id: orca-worker-launch
unit: model-delegation
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-executors
implemented: true
---

# Story: orca-worker-launch

## User Story

**As a** AI-DLC orchestrator
**I want** `aidlc-models delegate --stage --bolt --dry-run` returning the exact Orca argument array
**So that** the worker starts with exactly the resolved client, model and effort

Requirement: FR-8

## Acceptance Criteria

- [ ] **Given** executor `orca`, **When** delegate runs, **Then** the array is `orca orchestration worker-start --worktree current --agent <orca_agent> --model <model> [--effort <effort>] --spec <brief path>`
- [ ] **Given** effort mapped to `null`, **When** delegate runs, **Then** `--effort` is absent
- [ ] **Given** a model id failing the id pattern, **When** delegate runs, **Then** exit 5; no command is produced

## Technical Notes

- Module `src/models/delegate/orca.ts`.

## Dependencies

### Requires
- executor-selection

### Enables
- delegation-e2e-scenarios

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Spec brief path with spaces | single argument, no shell quoting |

## Out of Scope

- Supervising the worker lifecycle
