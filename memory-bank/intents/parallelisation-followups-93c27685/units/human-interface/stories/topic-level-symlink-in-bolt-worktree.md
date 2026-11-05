---
id: topic-level-symlink-in-bolt-worktree
unit: human-interface
intent: parallelisation-followups-93c27685
status: planned
priority: must
created: 2026-11-05T12:00:00.000Z
assigned_bolt: human-interface-symlink-roots-93c27685
implemented: false
---

# Story: topic-level-symlink-in-bolt-worktree

## User Story

**As a** maintainer of the worker command guard and the question path
**I want** the trusted topic worktree resolved by real path in the trusted-root check
**So that** a worker cannot reach a write or a tree it must not reach

## Acceptance Criteria

- [ ] **Given** a worker in a bolt worktree whose lexical `git.topic_worktree` path contains a symlink that resolves, by real path, to the bolt worktree or inside it, **When** the trusted root is resolved, **Then** it is refused (f-0a9981c3d95d)
- [ ] **Given** a trusted topic worktree outside the bolt worktree, **When** resolved, **Then** the result is unchanged

## Technical Notes

- `topicLevel` in `integrations/specsmd/src/autonomy/trusted-root.ts` compares real paths. Finding recorded in `memory-bank/bolts/human-interface-topic-worktree-93c27685/review-findings.md`.

## Dependencies

### Requires
- none

### Enables
- none
