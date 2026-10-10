---
id: worktree-provider-orca-git
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-worktrees-87d7fac1
implemented: true
---

# Story: worktree-provider-orca-git

## User Story

**As a** CLI command
**I want** worktrees created through Orca with a git fallback and verified after creation
**So that** worktrees are visible in Orca IDE when it runs and the result is always correct

## Acceptance Criteria

- [ ] **Given** `worktree_provider: orca` and `orca status` reports a reachable runtime, **When** a worktree is created, **Then** `orca worktree create --name <branch> --base-branch <base> --parent-worktree branch:<parent> --json` is called
- [ ] **Given** Orca returned a branch different from the requested name with no own commits and head equal to the base, **When** the result is verified, **Then** the branch is renamed to the requested name and `provider: orca`, actual path and base are returned
- [ ] **Given** Orca returned a branch with own commits or another head, **When** the result is verified, **Then** exit 3, nothing renamed or removed
- [ ] **Given** the runtime is unreachable or `worktree_provider: git`, **When** a worktree is created, **Then** `git worktree add -b <branch> <root>/<branch with / as -> <base>` is used and the fallback reason is logged
- [ ] **Given** a worktree created by either provider, **When** it is removed, **Then** removal goes through the same provider after an `--is-ancestor` check

## Requirements

- FR-5

## Technical Notes

- Interface `WorktreeProvider { create, remove, list }`; `FakeOrca` in tests.
- Observed Orca behavior recorded in requirements.md (A1).

## Dependencies

### Requires
- build-and-validate-branch-names

### Enables
- start-topic-branch
- integrate-work-branch
