---
id: mcp-policy-file
unit: tool-guards
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T15:43:38.000Z
assigned_bolt: tool-guards-mcp-policy-6d7e2dab
implemented: true
---

# Story: mcp-policy-file

## User Story

**As a** a project maintainer
**I want** a reviewed list of read-only MCP tools
**So that** everything else counts as a write

## Acceptance Criteria

- [ ] **Given** `memory-bank/mcp-policy.yaml` with a pattern, **When** a tool name in the plain, `mcp__plugin_` or `mcp__claude_ai_` form is matched, **Then** the match follows the pattern
- [ ] **Given** the shipped file, **When** the `clodus` research tools are matched, **Then** the read tools are listed and `research_save_report` is not
- [ ] **Given** a file with an unknown key, **When** it is validated, **Then** validation fails and names the key

## Technical Notes

- JSON schema in `src/schema/`.

## Dependencies

### Requires
- none

### Enables
- mcp-write-denied
