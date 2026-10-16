---
id: client-registration
unit: research-installer
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-installer-setup
implemented: true
---

# Story: client-registration

## User Story

**As a** developer installing Clodus
**I want** clodus and the researcher registered in Claude Code and Codex CLI
**So that** the agent is usable immediately in both clients

## Acceptance Criteria

- [ ] **Given** Claude Code selected, **When** applied, **Then** `.mcp.json` contains the `clodus` stdio server entry and `.claude/agents/researcher.md` is rendered; existing entries are preserved
- [ ] **Given** Codex CLI selected, **When** applied, **Then** the Codex config contains the `clodus` MCP server entry and the Codex researcher form is installed; existing entries are preserved
- [ ] **Given** a client not installed, **When** selected, **Then** setup warns and skips it

## Technical Notes

- Codex config location (user or project scope) decided in plan stage.

## Dependencies

### Requires
- client-form-rendering
- self-hosted-services-selection
- free-provider-selection

### Enables
- non-interactive-setup
- cross-client-e2e

## Edge Cases

- Covered by the acceptance criteria
