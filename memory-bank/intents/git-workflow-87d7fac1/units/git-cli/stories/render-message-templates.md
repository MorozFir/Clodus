---
id: render-message-templates
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-commits-87d7fac1
implemented: true
---

# Story: render-message-templates

## User Story

**As a** CLI command
**I want** templates for stage, completion, inception and integration commits and MR/PR bodies
**So that** messages keep the existing practice and follow `CLAUDE.md` section 2

## Acceptance Criteria

- [ ] **Given** stage `implement` of bolt `git-cli-naming-87d7fac1` in unit `git-cli`, **When** the stage template renders, **Then** `docs(git-cli): record stage implement of bolt git-cli-naming-87d7fac1` with a body listing every staged path of `git diff --cached --name-status` with its change kind, grouped by module
- [ ] **Given** bolt completion, **When** it renders, **Then** `docs(git-cli): complete bolt <bolt-id>`
- [ ] **Given** integration of a bolt or stage, **When** it renders, **Then** `merge(<intent-id>): integrate bolt <bolt-id>` / `integrate stage <stage>` with paths grouped by module
- [ ] **Given** an MR/PR, **When** it renders, **Then** sections Summary, Changes per module, Breaking changes, Verification
- [ ] **Given** any rendered message, **When** it is validated, **Then** `validateCommitMessage` passes
- [ ] **Given** a merge of a work branch, **When** the integration message renders, **Then** its body lists exactly the paths of `git diff --name-status <topic>...<branch>`
- [ ] **Given** a summary of any length, **When** a message renders, **Then** it is not truncated

## Requirements

- FR-15, FR-21

## Technical Notes

- Templates in code (`src/git/messages/`), not in user-editable files.
- Rules from the `commit:` section of `git.yaml` (FR-21); the summary is supplied by the caller after reading the diff.

## Dependencies

### Requires
- validate-commit-messages

### Enables
- commit-stage-artifacts
