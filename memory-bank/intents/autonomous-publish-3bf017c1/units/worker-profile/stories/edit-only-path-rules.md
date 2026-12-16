---
id: edit-only-path-rules
unit: worker-profile
intent: autonomous-publish-3bf017c1
status: complete
priority: should
created: 2026-12-15T17:12:53.000Z
assigned_bolt: worker-profile-edit-rules-3bf017c1
implemented: true
---

# Story: edit-only-path-rules

Requirement: FR-9

## User Story

As the developer, I want the worker permission profile to use only `Edit(...)` path rules, so that a worker starts
without "never matches" warnings and every path rule is effective.

## Acceptance Criteria

- [ ] **AC-1**: `permissions.allow` and `permissions.deny` of a generated profile contain no `Write(` entry.
- [ ] **AC-2**: every path pattern that had a `Write(...)` entry before has its `Edit(...)` entry (allow: worktree paths; deny: verification state, findings, test lock, conflicts, gates, `.claude/**`, `run-state.json` in the bolt worktree and the coordinator root).
- [ ] **AC-3**: existing hook tests for Write, Edit, MultiEdit and NotebookEdit on guarded paths pass unchanged.
