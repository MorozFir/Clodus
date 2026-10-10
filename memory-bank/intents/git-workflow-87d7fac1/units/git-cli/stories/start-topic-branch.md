---
id: start-topic-branch
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-worktrees-87d7fac1
implemented: true
---

# Story: start-topic-branch

## User Story

**As a** developer through intent-create
**I want** `aidlc-git topic start` to create the topic branch, its worktree and the inception branch and worktree
**So that** an intent starts from an up-to-date base without touching local `main` / `dev`

## Acceptance Criteria

- [ ] **Given** `--type feature --name git-workflow --intent git-workflow-87d7fac1` and a reachable remote, **When** it runs, **Then** `git fetch`, topic from `<remote>/dev`, topic worktree, inception branch `feature/git-workflow--inception--git-workflow-87d7fac1` and worktree
- [ ] **Given** `--type hotfix`, **When** it runs, **Then** the topic is created from `<remote>/main`
- [ ] **Given** an existing topic branch, inception branch or worktree path, **When** it runs, **Then** exit 3, nothing created
- [ ] **Given** fetch fails, **When** it runs, **Then** exit 5, nothing created
- [ ] **Given** success, **When** it completes, **Then** the `git:` block of `requirements.md` and a git event in `inception-log.md` are written in the inception worktree

## Requirements

- FR-6

## Technical Notes

- Local base branch is never checked out, reset or fast-forwarded by this command.

## Dependencies

### Requires
- worktree-provider-orca-git
- record-git-state

### Enables
- start-stage-and-bolt-branches
