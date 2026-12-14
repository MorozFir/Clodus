---
id: guards-documentation
unit: guards-docs
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T15:43:38.000Z
assigned_bolt: guards-docs-sync-6d7e2dab
implemented: true
---

# Story: guards-documentation

## User Story

**As a** a reader
**I want** every change documented in both languages
**So that** the guards can be operated without reading code

## Acceptance Criteria

- [ ] **Given** the finished intent, **When** `docs/en` and `docs/ru` are compared, **Then** the same files exist with the same content
- [ ] **Given** the pages, **When** they are read, **Then** they cover MCP policy and grants, the suite, commit scans, the cost warning, approval digests and accepted limits

## Technical Notes

- Pages: `docs/*/git/hooks.md`, `docs/*/git/cli.md`, `docs/*/git/configuration.md`, `docs/*/execution/configuration.md`, `docs/*/model-selection/guide.md`, `docs/*/verification/configuration.md`.

## Dependencies

### Requires
- none

### Enables
- none
