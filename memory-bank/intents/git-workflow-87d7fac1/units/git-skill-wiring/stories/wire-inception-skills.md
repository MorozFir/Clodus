---
id: wire-inception-skills
unit: git-skill-wiring
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-skill-wiring-skills-87d7fac1
implemented: true
---

# Story: wire-inception-skills

## User Story

**As a** inception agent
**I want** fixed `aidlc-git` calls in inception skills
**So that** inception creates ids, branches and commits through the CLI

## Acceptance Criteria

- [ ] **Given** `intent-create`, **When** it is read, **Then** steps call `id new`, `id check`, `topic start`
- [ ] **Given** `requirements`, `units`, `story-create`, `bolt-plan`, **When** they are read, **Then** `id check` before ids and `aidlc-git commit` at each checkpoint
- [ ] **Given** `review`, **When** it is read, **Then** `integrate --stage inception` after approval
- [ ] **Given** the materialized files, **When** `aidlc-sync verify` and the wiring test run, **Then** pass

## Requirements

- FR-18

## Technical Notes

- None

## Dependencies

### Requires
- None

### Enables
- wire-construction-skills
- wire-operations-and-master-skills
