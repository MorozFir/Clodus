---
id: release-and-hotfix-flow
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: should
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-delivery-87d7fac1
implemented: true
---

# Story: release-and-hotfix-flow

## User Story

**As a** developer through operations
**I want** `release start|finish` and `hotfix start|finish`
**So that** Gitflow for releases and hotfixes follows the same rules

## Acceptance Criteria

- [ ] **Given** `release start --version 1.2.0`, **When** it runs, **Then** `release/1.2.0` from `<remote>/dev` with its worktree
- [ ] **Given** `release finish`, **When** it runs, **Then** local tag `v1.2.0` and MR/PR files to `main` and `dev`
- [ ] **Given** `hotfix start --name x` and `hotfix finish --version 1.2.1`, **When** they run, **Then** `hotfix/x` from `<remote>/main`, tag `v1.2.1`, MR/PR files to `main` and `dev`
- [ ] **Given** an invalid SemVer, an existing tag or branch, **When** it runs, **Then** exit 3

## Requirements

- FR-12

## Technical Notes

- Tags are pushed only by `publish --confirm`.

## Dependencies

### Requires
- prepare-and-publish-pr

### Enables
- None
