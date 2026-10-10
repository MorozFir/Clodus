---
id: status-worktree-sources
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-10T19:55:00.000Z
assigned_bolt: git-cli-commits-87d7fac1
implemented: true
---

# Story: status-worktree-sources

## User Story

**As a** developer
**I want** `aidlc-git status` to see the work of an intent wherever its `git:` blocks are recorded
**So that** the topic worktree shows unmerged bolts and stages, not only what is committed on the topic

## Acceptance Criteria

- [ ] **Given** an intent whose bolt and stage work branches have uncommitted `git:` blocks in their own worktrees, **When** `aidlc-git status --intent <id>` runs from the topic worktree, **Then** every work branch is listed with provider, worktree and state, read from the worktrees of `git worktree list` and from the work-branch tips (current tree first)
- [ ] **Given** a work branch whose `bolt.md` on the topic tip has no `git.branch`, **When** status runs, **Then** its worktree is still reported, found through `git worktree list`
- [ ] **Given** `git rev-list` fails for a recorded branch, **When** status runs, **Then** the branch state is `unknown` with a warning naming the branch, not `unmerged`
- [ ] **Given** a bolt integrated by `aidlc-git integrate`, **When** status runs, **Then** the state `integrated` is decided by the recorded `integrated_commit`, not by ancestry alone

## Requirements

- FR-13, FR-14

## Technical Notes

- Follow-up of findings f-1a6ecc0d7103, f-726d6702ab5f, f-a00e13665805 and f-be8194e0c0a4 of bolt
  `git-cli-worktrees-87d7fac1`; f-a915 (rollback after a failed state write) of that bolt belongs to integrate.

## Dependencies

### Requires
- report-git-status

### Enables
- finish-intent-gate
