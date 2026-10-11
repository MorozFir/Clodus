---
id: protected-branch-guard
unit: git-guards
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-guards-bash-rules-87d7fac1
implemented: true
---

# Story: protected-branch-guard

## User Story

**As a** repository owner
**I want** the Bash guard to block writes to `main` and `dev`
**So that** protected branches change only through MR/PR

## Acceptance Criteria

- [ ] **Given** current branch `dev`, **When** `git commit`, `git merge x`, `git rebase`, `git reset`, `git push` is run through Bash, **Then** denied naming the rule
- [ ] **Given** current branch `dev`, **When** `git pull --ff-only` or `git merge --ff-only origin/dev` runs, **Then** allowed
- [ ] **Given** any branch, **When** `git push origin HEAD:main` or `git push origin dev`, **Then** denied
- [ ] **Given** `aidlc-git integrate ...`, **When** it runs, **Then** allowed (the guard sees only the outer command)

## Requirements

- FR-16

## Technical Notes

- Branch resolved from the effective cwd tracked by the existing shell parser; unknown cwd fails closed.

## Dependencies

### Requires
- None

### Enables
- branch-name-and-force-push-guard
- commit-message-guard
- human-only-publish-guard
