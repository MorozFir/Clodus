---
id: integrate-work-branch
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-commits-87d7fac1
implemented: true
---

# Story: integrate-work-branch

## User Story

**As a** skill step
**I want** `aidlc-git integrate --intent <id> (--stage <stage> | --bolt <id>)`
**So that** reviewed work reaches the topic branch through one safe merge

## Acceptance Criteria

- [ ] **Given** a clean work worktree and a clean topic worktree, **When** it runs, **Then** `git merge --no-ff` in the topic worktree with the rendered message; `integrated_commit` recorded; worktree removed by its provider; branch deleted
- [ ] **Given** a merge conflict, **When** it runs, **Then** `git merge --abort`, topic worktree clean on the pre-merge commit, exit 6 listing the conflicting files
- [ ] **Given** a dirty work worktree or topic worktree, **When** it runs, **Then** exit 3, nothing merged
- [ ] **Given** `bolt_integration: pr`, **When** it runs, **Then** no merge; title and body prepared for an MR/PR to the topic branch
- [ ] **Given** the branch is not an ancestor of the topic after the merge, **When** removal is attempted, **Then** nothing is deleted, exit 1

## Requirements

- FR-9

## Technical Notes

- None

## Dependencies

### Requires
- commit-stage-artifacts
- worktree-provider-orca-git

### Enables
- finish-intent-gate
