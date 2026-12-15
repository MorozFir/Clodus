---
id: autonomous-target-limit
unit: autonomous-guard
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-15T16:58:31.000Z
assigned_bolt: autonomous-guard-rules-3bf017c1
implemented: true
---

# Story: autonomous-target-limit

Requirement: FR-4

## User Story

As the developer, I want autonomous publish and merge limited to non-release targets, so that `main` keeps receiving changes only from a human.

## Acceptance Criteria

- [ ] **AC-1**: A target branch of the intent that is in `protected_branches` and differs from `target_branch` of `memory-bank/git.yaml` (with this project: `main`) denies both commands for the agent at every level; the message names the target.
- [ ] **AC-2**: Target `dev` and non-protected targets are allowed at level `autonomous`.
- [ ] **AC-3**: An unreadable target (missing `git:` block, invalid `git.yaml`) denies.
