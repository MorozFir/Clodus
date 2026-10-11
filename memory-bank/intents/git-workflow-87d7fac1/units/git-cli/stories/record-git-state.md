---
id: record-git-state
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-worktrees-87d7fac1
implemented: true
---

# Story: record-git-state

## User Story

**As a** CLI command
**I want** `git:` blocks in `requirements.md` and `bolt.md` and git events in the logs
**So that** the location of work is readable from artifacts

## Acceptance Criteria

- [ ] **Given** a branch is created, **When** state is recorded, **Then** `requirements.md` keys `topic_branch`, `base_branch`, `topic_worktree`, `inception_branch`, `operations_branch` or `bolt.md` keys `provider`, `branch`, `worktree`, `base_commit`, `integrated_commit` are set
- [ ] **Given** frontmatter with other keys and comments, **When** the block is written, **Then** other keys are unchanged and the write is atomic
- [ ] **Given** branch creation or integration, **When** it completes, **Then** a row is appended to the git events table of `inception-log.md` or `construction-log.md`

## Requirements

- FR-14

## Technical Notes

- Reuse `src/shared/frontmatter.ts` and `fs-atomic.ts`.

## Dependencies

### Requires
- cli-entrypoint-and-exit-codes

### Enables
- start-topic-branch
- gate-init-base-commit
- report-git-status
