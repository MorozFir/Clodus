---
id: mcp-write-denied
unit: tool-guards
intent: harness-guards-6d7e2dab
status: draft
priority: must
created: 2026-11-06T15:43:38Z
assigned_bolt: tool-guards-mcp-policy-6d7e2dab
implemented: false
---

# Story: mcp-write-denied

## User Story

**As a** a developer
**I want** an unlisted MCP tool refused in every mode
**So that** an agent cannot change an external system on its own

## Acceptance Criteria

- [ ] **Given** an unlisted tool, **When** `aidlc-hook pre-tool-use` runs in the main session, a subagent or a worker, **Then** the output is `permissionDecision: "deny"` naming the tool
- [ ] **Given** `permission_mode` `bypassPermissions` or `dontAsk`, **When** an unlisted tool is called, **Then** the decision is the same deny
- [ ] **Given** a listed tool, **When** the hook runs, **Then** it prints no decision
- [ ] **Given** any MCP tool, **When** the hook runs, **Then** the output never contains `ask`
- [ ] **Given** a session started with `--dangerously-skip-permissions`, **When** a write tool is called manually, **Then** the denial is recorded as evidence in the bolt

## Technical Notes

- Add a matcher entry `^mcp__` to `.claude/settings.json`; `mcp__memory` without `.*` would be an exact match.
- Sources: https://code.claude.com/docs/en/hooks and https://code.claude.com/docs/en/hooks-guide.

## Dependencies

### Requires
- mcp-policy-file

### Enables
- mcp-guard-fails-closed
- mcp-one-shot-grant
