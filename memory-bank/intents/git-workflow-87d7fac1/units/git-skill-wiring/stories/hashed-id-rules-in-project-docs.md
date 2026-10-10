---
id: hashed-id-rules-in-project-docs
unit: git-skill-wiring
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-skill-wiring-ordinal-cleanup-87d7fac1
implemented: true
---

# Story: hashed-id-rules-in-project-docs

## User Story

**As a** AI-DLC user
**I want** `CLAUDE.md` section 4, `memory-bank.yaml` naming and the id instructions of skills to describe R10
**So that** every instruction gives the same id format

## Acceptance Criteria

- [ ] **Given** `CLAUDE.md` section 4, **When** it is read, **Then** intent `<slug>-<hash>`, bolt `<unit-slug>-<bolt-slug>-<intent-hash>`, units and stories slug-only, single hash at the end of branch names, legacy ids
- [ ] **Given** `.specsmd/aidlc/memory-bank.yaml` `naming`, **When** it is read, **Then** the same formats and examples
- [ ] **Given** intent-create, units, story-create, bolt-plan, **When** they are read, **Then** id format text matches; generation is `aidlc-git id new`

## Requirements

- FR-3

## Technical Notes

- None

## Dependencies

### Requires
- None

### Enables
- None
