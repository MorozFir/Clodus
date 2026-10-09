---
id: render-message-templates
unit: git-cli
intent: git-workflow-87d7fac1
status: draft
priority: must
created: 2026-10-09T11:50:00Z
assigned_bolt: git-cli-commits-87d7fac1
implemented: false
---

# Story: render-message-templates

## User Story

**As a** CLI command
**I want** templates for stage, completion, inception and integration commits and MR/PR bodies
**So that** messages keep the existing practice and follow `CLAUDE.md` section 2

## Acceptance Criteria

- [ ] **Given** stage `implement` of bolt `git-cli-naming-87d7fac1` in unit `git-cli`, **When** the stage template renders, **Then** `docs(git-cli): record stage implement of bolt git-cli-naming-87d7fac1` with a body listing changed paths
- [ ] **Given** bolt completion, **When** it renders, **Then** `docs(git-cli): complete bolt <bolt-id>`
- [ ] **Given** integration of a bolt or stage, **When** it renders, **Then** `merge(<intent-id>): integrate bolt <bolt-id>` / `integrate stage <stage>` with paths grouped by module
- [ ] **Given** an MR/PR, **When** it renders, **Then** sections Summary, Changes per module, Breaking changes, Verification
- [ ] **Given** any rendered message, **When** it is validated, **Then** `validateCommitMessage` passes

## Requirements

- FR-15

## Technical Notes

- Templates in code (`src/git/messages/`), not in user-editable files.

## Dependencies

### Requires
- validate-commit-messages

### Enables
- commit-stage-artifacts
