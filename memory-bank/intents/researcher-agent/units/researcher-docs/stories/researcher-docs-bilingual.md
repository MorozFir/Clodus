---
id: researcher-docs-bilingual
unit: researcher-docs
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: researcher-docs-guide
implemented: true
---

# Story: researcher-docs-bilingual

## User Story

**As a** developer and team lead
**I want** documentation in `docs/en/research/` and `docs/ru/research/`
**So that** the team can install, configure, use and extend the researcher

## Acceptance Criteria

- [ ] **Given** both trees, **When** compared, **Then** they have the same files and headings
- [ ] **Given** the docs, **When** checked, **Then** they cover purpose, architecture, every `research_*` tool with schema, every config key, installation including self-hosted SearXNG, the decision report summary and the papers gap and adding a provider, usage in Claude Code and Codex CLI, benchmark rerun, rate-limit and guard behavior, operational notes
- [ ] **Given** the decision report, **When** referenced, **Then** the docs summarize selected tools per class with a link to the report

## Technical Notes

- None

## Dependencies

### Requires
- cross-client-e2e

### Enables
- None

## Edge Cases

- Covered by the acceptance criteria
