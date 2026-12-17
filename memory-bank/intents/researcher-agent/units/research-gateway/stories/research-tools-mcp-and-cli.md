---
id: research-tools-mcp-and-cli
unit: research-gateway
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-gateway-routing
implemented: true
---

# Story: research-tools-mcp-and-cli

## User Story

**As a** researcher agent in any MCP client
**I want** MCP tools and CLI commands for web, docs, code and paper search and page fetch
**So that** research works identically in Claude Code, Codex CLI and the terminal

## Acceptance Criteria

- [ ] **Given** `clodus serve --mcp`, **When** `tools/list` runs, **Then** `research_web_search`, `research_docs_search`, `research_code_search`, `research_paper_search` and `research_fetch` are listed with strict input and output schemas
- [ ] **Given** a search call, **When** it succeeds, **Then** each item has URL, title, snippet, provider id and retrieval timestamp, and the result has served_by, failures and estimated cost
- [ ] **Given** `clodus research web-search --json <query>`, **When** run, **Then** the output equals the MCP tool result for the same input
- [ ] **Given** the docs tool, **When** called with library and version, **Then** they are passed to providers that support versions and ignored by others with a note

## Technical Notes

- Search and fetch services are shared by the MCP tools and the CLI commands, so both forms return the same result structure.
- A tool failure that must reach the client with detail (all providers failed) is returned as `mcp.ToolError`; every other handler error stays masked as a generic internal error.

## Dependencies

### Requires
- mcp-stdio-server
- class-routing-and-fallback

### Enables
- client-form-rendering

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| client closes stdin while a research call is in flight (the MCP SDK cancels the handler context) | the provider attempt or network fetch is cancelled; the audit entry (status `cancelled`) is still written; a fetch whose body was fully read before the cancellation still stores its fetch log row; no result is delivered |
| all providers failed | the result is an error listing each provider and its reason, without internal paths or stack traces |
