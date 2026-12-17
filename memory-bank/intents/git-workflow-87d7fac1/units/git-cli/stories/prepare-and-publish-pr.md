---
id: prepare-and-publish-pr
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-delivery-87d7fac1
implemented: true
---

# Story: prepare-and-publish-pr

## User Story

**As a** developer
**I want** `aidlc-git pr prepare` and `aidlc-git publish --confirm`
**So that** nothing is pushed or opened without my explicit confirmation

## Acceptance Criteria

- [ ] **Given** `pr prepare` for the topic, **When** it runs, **Then** title and body are written to a file under the intent directory
- [ ] **Given** `publish` without `--confirm`, **When** it runs, **Then** exact push and `pr_tool` commands are printed, no side effects, exit 0
- [ ] **Given** `publish --confirm`, **When** it runs, **Then** the branch is pushed and the MR/PR is opened with the prepared file (tests use a bare local remote and a fake `pr_tool`)
- [ ] **Given** a target of `main` or `dev`, **When** publish runs, **Then** it always opens an MR/PR, never pushes to the protected branch

## Requirements

- FR-11

## Technical Notes

- None

## Dependencies

### Requires
- finish-intent-gate

### Enables
- release-and-hotfix-flow
