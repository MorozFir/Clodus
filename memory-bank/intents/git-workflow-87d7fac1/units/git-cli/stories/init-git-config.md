---
id: init-git-config
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T12:12:56.000Z
assigned_bolt: git-cli-delivery-87d7fac1
implemented: true
---

# Story: init-git-config

## User Story

**As a** developer through project-init
**I want** `aidlc-git config init` to write a validated `memory-bank/git.yaml` including the `commit:` rules
**So that** commit rules are chosen once at project initialization and applied everywhere

## Acceptance Criteria

- [ ] **Given** no `memory-bank/git.yaml` and no options, **When** `config init` runs, **Then** the file is written with every default, including `commit:` (convention, types, scope, body_required, forbidden_patterns, language, style) and a bilingual header comment
- [ ] **Given** options `--commit-type` (repeatable), `--scope required|optional`, `--body-required`, `--forbidden-pattern` (repeatable), `--language en|ru|any`, `--style <text>`, **When** it runs, **Then** the written values equal the options and the file passes `loadGitConfig`
- [ ] **Given** an invalid option value (unknown scope, invalid regular expression), **When** it runs, **Then** exit 2 or 7 naming the option; nothing written
- [ ] **Given** an existing `memory-bank/git.yaml`, **When** it runs, **Then** exit 3, the file is unchanged

## Requirements

- FR-21, FR-19

## Technical Notes

- Writes atomically with `src/shared/fs-atomic.ts`.

## Dependencies

### Requires
- git-config-schema
- validate-commit-messages

### Enables
- wire-project-init-commit-rules
