---
id: start-stage-and-bolt-branches
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-worktrees-87d7fac1
implemented: true
---

# Story: start-stage-and-bolt-branches

## User Story

**As a** construction or operations skill step
**I want** `aidlc-git bolt start <bolt-id>` and `stage start --stage inception|operations`
**So that** each bolt and stage runs in its own branch and worktree from the topic tip

## Acceptance Criteria

- [ ] **Given** a planned bolt whose `requires_bolts` all have `integrated_commit` contained in the topic branch, **When** `bolt start` runs, **Then** branch and worktree created from the topic tip; `git.base_commit` = that tip
- [ ] **Given** a required bolt not integrated, **When** `bolt start` runs, **Then** exit 3 naming every missing bolt
- [ ] **Given** a bolt already started (recorded branch exists), **When** `bolt start` runs, **Then** exit 3 with the recorded branch and worktree
- [ ] **Given** `stage start --intent <id> --stage operations`, **When** it runs, **Then** `operations_branch` is recorded in `requirements.md`

## Requirements

- FR-7

## Technical Notes

- Topic branch read from `requirements.md` `git.topic_branch`, never from the current branch name.

## Dependencies

### Requires
- start-topic-branch

### Enables
- None
