---
id: model-configuration-reference
unit: model-selection-docs
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-selection-docs-guide
implemented: true
---

# Story: model-configuration-reference

## User Story

**As a** project maintainer
**I want** a reference of every key of the three configuration files and the CLI
**So that** I can write valid rules and read command output

Requirement: FR-13

## Acceptance Criteria

- [ ] **Given** the reference in both languages, **When** it is read, **Then** every schema key, default and CLI command with exit codes is listed
- [ ] **Given** YAML examples in the reference, **When** the docs example test runs, **Then** each example validates against its schema

## Technical Notes

- Example test in `integrations/specsmd/src/models/config/docs-examples.test.ts`.

## Dependencies

### Requires
- model-selection-guide

### Enables
- None

## Out of Scope

- Generated API docs
