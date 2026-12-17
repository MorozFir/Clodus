---
id: mcp-dependency-review-skill
unit: supply-chain
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T15:43:38.000Z
assigned_bolt: supply-chain-audit-6d7e2dab
implemented: true
---

# Story: mcp-dependency-review-skill

## User Story

**As a** a developer
**I want** a static review of MCP and image references
**So that** mutable references are seen before approval

## Acceptance Criteria

- [ ] **Given** a `.mcp.json` or compose file, **When** the skill is applied, **Then** references are classified without running them
- [ ] **Given** the skill file, **When** it is read, **Then** it carries the header required by the notices file

## Technical Notes

- Adapt from `skills/mcp-dependency-review` at the pinned commit.

## Dependencies

### Requires
- third-party-notices-scope

### Enables
- none
