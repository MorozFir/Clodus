---
id: docs-bilingual-sync
unit: methodology-docs
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: methodology-docs-docs-sync-93c27685
implemented: true
---

# Story: docs-bilingual-sync

## User Story

**As a** reader of the project documentation
**I want** the changed behaviour of `aidlc-run`, `aidlc-gate`, `aidlc-git intent finish` and `aidlc-metrics` described in English and Russian
**So that** the intent is complete (CLAUDE.md section 6)

## Acceptance Criteria

- [ ] **Given** the changes of the units, **When** the documentation is read, **Then** `docs/en/` and `docs/ru/` contain identical content for purpose, components, interfaces, configuration, usage and operational notes
- [ ] **Given** the root READMEs, **When** affected, **Then** `README.md` and `README.ru.md` are updated

## Technical Notes

- Triage against the code of the topic branch first.

## Dependencies

### Requires
- none

### Enables
- none
