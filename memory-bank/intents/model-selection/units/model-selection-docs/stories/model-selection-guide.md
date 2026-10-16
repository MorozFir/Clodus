---
id: model-selection-guide
unit: model-selection-docs
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-selection-docs-guide
implemented: true
---

# Story: model-selection-guide

## User Story

**As a** developer
**I want** a bilingual guide to tiers, effort, layers, complexity and delegation
**So that** I can configure and use model selection without reading the code

Requirement: FR-13

## Acceptance Criteria

- [ ] **Given** `docs/en/model-selection/guide.md` and `docs/ru/model-selection/guide.md`, **When** they are compared, **Then** they have the same sections: purpose, concepts, layers and precedence, complexity rubric, delegation with and without Orca, run records, troubleshooting
- [ ] **Given** the vocabulary rule of design section 1, **When** the docs are reviewed, **Then** no forbidden words appear

## Technical Notes

- Design: see `design.md`.

## Dependencies

### Requires
- project-model-rules-wiring

### Enables
- None

## Out of Scope

- Tutorials for each client
