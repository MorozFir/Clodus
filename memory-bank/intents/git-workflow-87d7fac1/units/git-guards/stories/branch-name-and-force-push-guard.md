---
id: branch-name-and-force-push-guard
unit: git-guards
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-guards-bash-rules-87d7fac1
implemented: true
---

# Story: branch-name-and-force-push-guard

## User Story

**As a** repository owner
**I want** the Bash guard to block non-conforming branch names and force pushes
**So that** branches follow R2 and topic history is not rewritten

## Acceptance Criteria

- [ ] **Given** `git checkout -b`, `git switch -c`, `git branch <name>`, `git worktree add -b <name>` with a non-conforming name, **When** it runs, **Then** denied with the expected pattern
- [ ] **Given** a conforming name, **When** it runs, **Then** allowed
- [ ] **Given** `git push --force`, `-f`, `--force-with-lease` or `+refspec` to a topic or work branch, **When** it runs, **Then** denied

## Requirements

- FR-16

## Technical Notes

- Uses `classifyBranchName` from git-cli.

## Dependencies

### Requires
- protected-branch-guard

### Enables
- None
