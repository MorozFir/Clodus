---
id: report-git-status
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-worktrees-87d7fac1
implemented: true
---

# Story: report-git-status

## User Story

**As a** developer or master skill
**I want** `aidlc-git status [--intent <id>]`
**So that** I see where the work of an intent lives and what is merged

## Acceptance Criteria

- [ ] **Given** an intent with topic, integrated and unmerged bolts, **When** `status` runs, **Then** each branch is listed with provider, worktree and state `integrated`, `unmerged` or `missing`
- [ ] **Given** a recorded worktree path that no longer exists, **When** it runs, **Then** it is reported as `missing`
- [ ] **Given** a legacy intent without `git:`, **When** it runs, **Then** it is reported as `legacy`
- [ ] **Given** `--json`, **When** it runs, **Then** the same data as JSON

## Requirements

- FR-13

## Technical Notes

- None

## Dependencies

### Requires
- record-git-state

### Enables
- None
