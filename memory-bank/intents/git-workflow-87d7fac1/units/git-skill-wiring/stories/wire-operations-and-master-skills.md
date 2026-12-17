---
id: wire-operations-and-master-skills
unit: git-skill-wiring
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-skill-wiring-skills-87d7fac1
implemented: true
---

# Story: wire-operations-and-master-skills

## User Story

**As a** operations and master agents
**I want** fixed `aidlc-git` calls in operations and master skills
**So that** operations branches, version tags and status reports come from the CLI

## Acceptance Criteria

- [ ] **Given** `operations/build`, **When** it is read, **Then** `stage start --stage operations` and the version tag from `release`
- [ ] **Given** `master/analyze-context`, `route-request`, **When** they are read, **Then** they read `git:` blocks or `aidlc-git status --json` to report where work lives

## Requirements

- FR-18

## Technical Notes

- None

## Dependencies

### Requires
- wire-inception-skills

### Enables
- None
