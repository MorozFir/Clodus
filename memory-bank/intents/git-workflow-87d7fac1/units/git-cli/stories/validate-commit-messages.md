---
id: validate-commit-messages
unit: git-cli
intent: git-workflow-87d7fac1
status: draft
priority: must
created: 2026-10-09T11:50:00Z
assigned_bolt: git-cli-foundation-87d7fac1
implemented: false
---

# Story: validate-commit-messages

## User Story

**As a** CLI, Bash guard and `commit-msg` hook
**I want** one validator of commit messages
**So that** generated and hand-written messages follow `CLAUDE.md` section 2 everywhere

## Acceptance Criteria

- [ ] **Given** `docs(git-cli): record stage plan of bolt git-cli-naming-87d7fac1`, **When** it is validated, **Then** pass
- [ ] **Given** a subject without a type, with an unknown type or longer than 100 characters, **When** it is validated, **Then** fail naming the rule
- [ ] **Given** a body with `Co-Authored-By:` or `Generated with` or any `agent_mention_patterns` match, **When** it is validated, **Then** fail naming the pattern
- [ ] **Given** `Merge branch ...` produced by git for a merge without template, **When** it is validated, **Then** fail; merges use `merge(<scope>): ...`

## Requirements

- FR-15, FR-16, FR-17

## Technical Notes

- Export `validateCommitMessage(text, config)` from `src/git/rules/`; used by FR-15 tests, FR-16 and FR-17.

## Dependencies

### Requires
- git-config-schema

### Enables
- render-message-templates
