---
id: mcp-stdio-server
unit: clodus-skeleton
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: clodus-skeleton-foundation
implemented: true
---

# Story: mcp-stdio-server

## User Story

**As a** module author
**I want** `clodus serve --mcp` to expose every registered tool over stdio with strict JSON Schemas
**So that** MCP clients such as Claude Code and Codex CLI call clodus capabilities uniformly

## Acceptance Criteria

- [ ] **Given** a tool registered through the fx registry with input and output JSON Schemas, **When** a client calls `tools/list`, **Then** the tool is listed with both schemas
- [ ] **Given** a call whose arguments violate the input schema, **When** it is handled, **Then** the result has `isError: true` with a validation message and no internal paths or stack traces
- [ ] **Given** a handler that returns an internal error, **When** it is called, **Then** the result has `isError: true` with a generic message and the error is logged to stderr
- [ ] **Given** `--read-only`, **When** the server starts, **Then** tools marked as write tools are not registered

## Technical Notes

- `modelcontextprotocol/go-sdk`; stdio only in this intent (HTTP transport out of scope).

## Dependencies

### Requires
- go-module-scaffold

### Enables
- research-tools-mcp-and-cli

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| client closes stdin | server exits 0 after in-flight calls finish or time out |
| handler panics | recovered, returned as `isError: true` |
