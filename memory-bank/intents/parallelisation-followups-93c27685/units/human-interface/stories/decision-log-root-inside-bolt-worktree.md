---
id: decision-log-root-inside-bolt-worktree
unit: human-interface
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-11-05T12:00:00.000Z
assigned_bolt: human-interface-symlink-roots-93c27685
implemented: true
---

# Story: decision-log-root-inside-bolt-worktree

## User Story

**As a** maintainer of the worker command guard and the question path
**I want** the gate decision log root refused when inside the bolt worktree
**So that** a worker cannot reach a write or a tree it must not reach

## Acceptance Criteria

- [ ] **Given** a trusted topic worktree equal to or inside the bolt worktree (by real path), **When** `decisionLogRoot` in the gate loop context resolves the log root, **Then** it is rejected, not only on equality (f-c2713ef207d4)
- [ ] **Given** a trusted topic worktree outside the bolt worktree, **When** resolved, **Then** the result is unchanged

## Technical Notes

- `decisionLogRoot` in `integrations/specsmd/src/gate/loop/context.ts`. Finding recorded in `memory-bank/bolts/human-interface-topic-worktree-93c27685/review-findings.md`.

## Dependencies

### Requires
- none

### Enables
- none
