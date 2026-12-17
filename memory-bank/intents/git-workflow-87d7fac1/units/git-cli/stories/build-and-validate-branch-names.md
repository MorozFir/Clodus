---
id: build-and-validate-branch-names
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-foundation-87d7fac1
implemented: true
---

# Story: build-and-validate-branch-names

## User Story

**As a** CLI command or guard
**I want** one function that builds branch names from ids and one pattern that validates any name
**So that** the CLI, the Bash guard and the repository hooks agree on naming

## Acceptance Criteria

- [ ] **Given** topic `feature/git-workflow`, bolt `git-cli-naming-87d7fac1`, intent `git-workflow-87d7fac1`, **When** the construction name is built, **Then** `feature/git-workflow--construction--git-cli-naming--git-workflow-87d7fac1`
- [ ] **Given** stage inception or operations, **When** the name is built, **Then** `<topic>--inception--<intent-id>` / `<topic>--operations--<intent-id>`
- [ ] **Given** a legacy bolt id without hash, **When** the name is built, **Then** the full bolt id is the segment
- [ ] **Given** a built name longer than `name_max_length`, **When** it is built, **Then** exit 3 naming the ids to shorten; no truncation
- [ ] **Given** names `main`, `feature/x`, `feature/x--construction--a--b-87d7fac1`, `foo/x`, `feature/X`, `feature/x--build--y`, **When** they are validated, **Then** only conforming names pass; the result names the kind (topic, work, release, hotfix, protected)

## Requirements

- FR-4

## Technical Notes

- Export `buildBranchName`, `classifyBranchName`; `release/<semver>`, `hotfix/<name>` included.
- Worktree directory for the git provider: branch with `/` replaced by `-`.

## Dependencies

### Requires
- generate-hashed-ids
- git-config-schema

### Enables
- worktree-provider-orca-git
