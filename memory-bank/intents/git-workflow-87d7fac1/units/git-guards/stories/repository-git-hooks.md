---
id: repository-git-hooks
unit: git-guards
intent: git-workflow-87d7fac1
status: draft
priority: must
created: 2026-10-09T12:00:00Z
assigned_bolt: git-guards-repo-hooks-87d7fac1
implemented: false
---

# Story: repository-git-hooks

## User Story

**As a** developer
**I want** tracked `commit-msg`, `pre-commit` and `pre-push` hooks
**So that** the same rules apply to my own git commands

## Acceptance Criteria

- [ ] **Given** `commit-msg` with an invalid message or a trailer, **When** I commit, **Then** the commit is refused with the rule
- [ ] **Given** `pre-commit` on `main` or `dev`, **When** I commit, **Then** refused
- [ ] **Given** `pre-push` with a protected target ref or a non-fast-forward update of a topic branch, **When** I push, **Then** refused
- [ ] **Given** a merge commit created by `aidlc-git integrate`, **When** hooks run, **Then** accepted

## Requirements

- FR-17

## Technical Notes

- Hooks are POSIX `sh` wrappers in `integrations/specsmd/githooks/` calling `aidlc-hook git-hook <name>`.

## Dependencies

### Requires
- None

### Enables
- install-git-hooks
