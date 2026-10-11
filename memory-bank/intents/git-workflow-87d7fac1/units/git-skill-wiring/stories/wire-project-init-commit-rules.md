---
id: wire-project-init-commit-rules
unit: git-skill-wiring
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T12:12:56.000Z
assigned_bolt: git-skill-wiring-skills-87d7fac1
implemented: true
---

# Story: wire-project-init-commit-rules

## User Story

**As a** developer initializing AI-DLC
**I want** `master/project-init` to ask for the commit rules and call `aidlc-git config init`
**So that** the project's commit conventions are set during initialization, not hard-coded

## Acceptance Criteria

- [ ] **Given** the patched `project-init` skill, **When** it is read, **Then** it has a step that asks for convention, types, scope, body_required, forbidden_patterns, language and style, showing each default
- [ ] **Given** the same step, **When** it is read, **Then** it names the exact `aidlc-git config init` call with the chosen options and states that an existing `git.yaml` is kept
- [ ] **Given** the commit steps of inception and construction skills, **When** they are read, **Then** they instruct to read `git diff --cached` before writing the summary and to follow `commit.style` and `commit.language`
- [ ] **Given** the materialized files, **When** `aidlc-sync verify` and the wiring test run, **Then** pass

## Requirements

- FR-21, FR-18

## Technical Notes

- Patch through `aidlc-sync`; `CLAUDE.md` section 2 refers to `memory-bank/git.yaml` for the configurable rules.

## Dependencies

### Requires
- init-git-config
- wire-inception-skills

### Enables
- git-workflow-guide
