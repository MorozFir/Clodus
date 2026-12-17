---
id: reject-numeric-ids-in-scripts
unit: git-skill-wiring
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-skill-wiring-ordinal-cleanup-87d7fac1
implemented: true
---

# Story: reject-numeric-ids-in-scripts

## User Story

**As a** AI-DLC user
**I want** `bolt-complete.cjs` and `artifact-validator.cjs` to reject numeric ids
**So that** legacy numeric handling cannot reintroduce ordinal ids

## Acceptance Criteria

- [ ] **Given** `bolt-complete.cjs 016`, **When** it runs, **Then** non-zero exit with a message naming the symbolic format
- [ ] **Given** `artifact-validator.cjs` on `001-name`, **When** it runs, **Then** it reports the id as invalid
- [ ] **Given** a symbolic or hashed id, **When** they run, **Then** existing behavior

## Requirements

- FR-3

## Technical Notes

- None

## Dependencies

### Requires
- None

### Enables
- None
