---
id: commit-stage-artifacts
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-commits-87d7fac1
implemented: true
---

# Story: commit-stage-artifacts

## User Story

**As a** skill step
**I want** `aidlc-git commit --intent <id> --stage <stage> [--bolt <id>] --summary <text>`
**So that** stage artifacts are committed uniformly on the right branch

## Acceptance Criteria

- [ ] **Given** the recorded branch of the bolt is checked out with changes in stage paths, **When** it runs, **Then** a commit with the rendered message containing only those paths
- [ ] **Given** a protected branch or a branch other than the recorded one, **When** it runs, **Then** exit 3, nothing committed
- [ ] **Given** no changes in stage paths, **When** it runs, **Then** exit 3 `nothing to commit`
- [ ] **Given** changes outside stage paths, **When** it runs, **Then** they stay uncommitted and are listed as a warning

## Requirements

- FR-8

## Technical Notes

- Stage paths: intent directory for inception, bolt directory plus `owned_paths` for construction.

## Dependencies

### Requires
- render-message-templates

### Enables
- integrate-work-branch
