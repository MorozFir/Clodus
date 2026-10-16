---
id: catalogue-coverage-check
unit: model-config
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-config-catalog
implemented: true
---

# Story: catalogue-coverage-check

## User Story

**As a** toolkit maintainer
**I want** a test that every stage used by AI-DLC agent definitions, skills and bolt types is in the catalogue and every catalogue key is used
**So that** the catalogue cannot drift from the methodology files

Requirement: FR-2

## Acceptance Criteria

- [ ] **Given** stage headings of all bolt type files and role definitions `.claude/agents/aidlc-*.md`, **When** the coverage test runs, **Then** each maps to exactly one catalogue key via a fixed mapping table, and the test fails listing missing keys
- [ ] **Given** a catalogue key not referenced by any definition, **When** the coverage test runs, **Then** the test fails listing the orphan key
- [ ] **Given** the `model:` frontmatter of each `aidlc-*` role, **When** compared with the catalogue at complexity `medium`, **Then** they are equal

## Technical Notes

- Test in `src/models/catalog/coverage.test.ts`.

## Dependencies

### Requires
- built-in-stage-catalogue

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Optional stage (ddd ADR) | still requires a key |

## Out of Scope

- Checking prompts' content
