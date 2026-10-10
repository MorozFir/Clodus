---
id: commit-message-guard
unit: git-guards
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-guards-bash-rules-87d7fac1
implemented: true
---

# Story: commit-message-guard

## User Story

**As a** repository owner
**I want** the Bash guard to check inline commit messages
**So that** agent commits follow `CLAUDE.md` section 2 without attribution

## Acceptance Criteria

- [ ] **Given** `git commit -m "fix stuff"`, **When** it runs, **Then** denied: not Conventional Commits
- [ ] **Given** `git commit -m "docs(x): y" -m "Co-Authored-By: ..."`, **When** it runs, **Then** denied: attribution trailer
- [ ] **Given** a heredoc or `-F <file>` message, **When** it runs, **Then** the message text or file is validated the same way; unreadable → denied
- [ ] **Given** a valid message, **When** it runs, **Then** allowed

## Requirements

- FR-16

## Technical Notes

- Uses `validateCommitMessage` from git-cli.

## Dependencies

### Requires
- protected-branch-guard

### Enables
- None
