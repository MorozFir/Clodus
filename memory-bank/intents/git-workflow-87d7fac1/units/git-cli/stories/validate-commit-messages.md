---
id: validate-commit-messages
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-foundation-87d7fac1
implemented: true
---

# Story: validate-commit-messages

## User Story

**As a** CLI, Bash guard and `commit-msg` hook
**I want** one validator of commit messages
**So that** generated and hand-written messages follow `CLAUDE.md` section 2 everywhere

## Acceptance Criteria

- [ ] **Given** `docs(git-cli): record stage plan of bolt git-cli-naming-87d7fac1`, **When** it is validated, **Then** pass
- [ ] **Given** a subject without a type or with a type not in `commit.types`, **When** it is validated, **Then** fail naming the rule
- [ ] **Given** a subject or body matching any `commit.forbidden_patterns` entry (built-in defaults `Co-[Aa]uthored-[Bb]y:` and `[Gg]enerated (with|by)`), **When** it is validated, **Then** fail naming the pattern
- [ ] **Given** `Merge branch ...` produced by git for a merge without template, **When** it is validated, **Then** fail; merges use `merge(<scope>): ...`
- [ ] **Given** `commit.scope: required` and a subject without scope, **When** it is validated, **Then** fail naming the rule; with `commit.scope: optional` the same subject passes
- [ ] **Given** `commit.body_required: true` and a message without a body, **When** it is validated, **Then** fail naming the rule
- [ ] **Given** a valid subject and body of any length (for example a 500-character subject), **When** it is validated, **Then** no length rule applies and it passes

## Requirements

- FR-15, FR-16, FR-17

## Technical Notes

- Export `validateCommitMessage(text, config)` from `src/git/rules/`; used by FR-15 tests, FR-16 and FR-17.
- All rules come from the `commit:` section of `memory-bank/git.yaml` (FR-19, FR-21); there is no length limit on commit text.
- `commit.language` and `commit.style` are guidance for message authors and generators; the validator does not check them.

## Dependencies

### Requires
- git-config-schema

### Enables
- render-message-templates
