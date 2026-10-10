---
id: gate-init-base-commit
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-worktrees-87d7fac1
implemented: true
---

# Story: gate-init-base-commit

## User Story

**As a** verification loop
**I want** `aidlc-gate init` to use `git.base_commit` of `bolt.md`
**So that** `bolt start` and the verification loop agree on the base of the bolt

## Acceptance Criteria

- [ ] **Given** `bolt.md` with `git.base_commit` and `git.branch`, HEAD descends from it on that branch, **When** `aidlc-gate init` runs, **Then** the loop state `base_commit` equals `git.base_commit`
- [ ] **Given** HEAD does not descend from `git.base_commit` or the current branch differs from `git.branch`, **When** init runs, **Then** init refuses with the reason (gate exit FAIL)
- [ ] **Given** `bolt.md` without `git:`, **When** init runs, **Then** behavior is unchanged (`HEAD`)

## Requirements

- FR-14

## Technical Notes

- Change in `src/gate/loop/commands-lifecycle.ts`; existing gate tests stay green.

## Dependencies

### Requires
- record-git-state

### Enables
- None
