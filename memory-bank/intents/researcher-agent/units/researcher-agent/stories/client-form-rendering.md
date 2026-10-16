---
id: client-form-rendering
unit: researcher-agent
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: researcher-agent-definition
implemented: true
---

# Story: client-form-rendering

## User Story

**As a** maintainer of agents
**I want** `clodus agent render` to produce the Claude Code sub-agent and the Codex CLI form from the canonical definition, and `clodus agent check` to detect drift
**So that** client forms never diverge from the source

## Acceptance Criteria

- [ ] **Given** the canonical definition, **When** `clodus agent render researcher` runs, **Then** `.claude/agents/researcher.md` (with frontmatter: name, description, tools) and the Codex form are written
- [ ] **Given** a hand edit in a rendered file, **When** `clodus agent check` runs, **Then** it exits non-zero naming the file
- [ ] **Given** unchanged inputs, **When** rendered twice, **Then** outputs are byte-identical

## Technical Notes

- Codex form (AGENTS.md section, Codex prompt or skill) decided in plan stage from current Codex CLI capabilities.

## Dependencies

### Requires
- canonical-agent-definition
- research-tools-mcp-and-cli

### Enables
- client-registration

## Edge Cases

- Covered by the acceptance criteria
