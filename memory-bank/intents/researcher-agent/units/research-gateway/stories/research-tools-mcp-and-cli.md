---
id: research-tools-mcp-and-cli
unit: research-gateway
intent: researcher-agent
status: draft
priority: must
created: 2026-10-09T12:40:00Z
assigned_bolt: research-gateway-routing
implemented: false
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

- None

## Dependencies

### Requires
- mcp-stdio-server
- class-routing-and-fallback

### Enables
- client-form-rendering

## Edge Cases

- Covered by the acceptance criteria
