---
id: topic-worktree-not-bolt-worktree
unit: human-interface
intent: parallelisation-followups-93c27685
status: planned
priority: must
created: 2026-11-05T08:00:00.000Z
assigned_bolt: human-interface-topic-worktree-93c27685
implemented: false
---

# Story: topic-worktree-not-bolt-worktree

## User Story

**As a** maintainer of the worker command guard and the question path
**I want** the coordinator root never resolved inside the bolt worktree
**So that** a worker cannot reach a write or a tree it must not reach

## Acceptance Criteria

- [ ] **Given** a worker in a bolt worktree whose trusted topic worktree (or a relative `git.topic_worktree`) resolves, by real path, to the bolt worktree itself or inside it, **When** `aidlc-run ask` or an answer command resolves the coordinator root, **Then** it fails with the reason (f-45c73cae0411)
- [ ] **Given** a trusted topic worktree outside the bolt worktree, **When** resolved, **Then** the result is unchanged

## Technical Notes

- `resolveCoordinatorRoot` in `integrations/specsmd/src/run/questions/worktrees.ts` compares real paths. Finding recorded in `memory-bank/bolts/human-interface-guard-high-fixes-93c27685/review-findings.md`.

## Dependencies

### Requires
- none

### Enables
- none
