---
id: mcp-write-denied
unit: tool-guards
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T15:43:38.000Z
assigned_bolt: tool-guards-mcp-policy-6d7e2dab
implemented: true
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
- [ ] **Given** a fresh ephemeral Codex session started with `--dangerously-bypass-approvals-and-sandbox` and reviewed native hooks, **When** an unlisted local sentinel MCP write is actually attempted, **Then** the hook denial, zero handler calls, client version, effective isolated configuration and runtime evidence are recorded in the bolt

## Technical Notes

- Add a matcher entry `^mcp__` to `.claude/settings.json`; `mcp__memory` without `.*` would be an exact match.
- Sources: https://code.claude.com/docs/en/hooks and https://code.claude.com/docs/en/hooks-guide.

## Dependencies

### Requires
- mcp-policy-file

### Enables
- mcp-guard-fails-closed
- mcp-one-shot-grant


## Client migration decision

On 2026-11-08 the coordinator conveyed the developer's current-client instruction and authorized adapting AC-5 from the Claude-specific --dangerously-skip-permissions option to Codex's --dangerously-bypass-approvals-and-sandbox. The original Claude option was not tested. Stable reference mcp-write-denied#AC-5 is retained; historical gate evidence is unchanged. Acceptance still requires an actual runtime MCP attempt and a local handler count of zero, not a synthetic hook payload or a tool excluded from the catalog.

Official native-hook contract: https://learn.chatgpt.com/docs/hooks. MCP configuration: https://learn.chatgpt.com/docs/extend/mcp?surface=cli. Exact hook trust, project-layer trust and effective hook/server inventory must be checked before the isolated invocation. Managed controls remain enabled. No persistent Codex integration is claimed merely because an ignored generated .codex file exists.
