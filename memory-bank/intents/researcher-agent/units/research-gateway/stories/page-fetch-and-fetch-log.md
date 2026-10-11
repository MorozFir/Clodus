---
id: page-fetch-and-fetch-log
unit: research-gateway
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-gateway-routing
implemented: true
---

# Story: page-fetch-and-fetch-log

## User Story

**As a** researcher agent
**I want** pages fetched as clean text and every fetch recorded per session
**So that** citations can be verified against what was actually read

## Acceptance Criteria

- [ ] **Given** an HTML URL, **When** `research_fetch` runs, **Then** it returns main-content text, title, final URL after redirects, content hash and truncation flag
- [ ] **Given** a fetch, **When** it completes, **Then** the session fetch log in `state.db` stores session id, URL, final URL, timestamp and normalized text
- [ ] **Given** a URL with a non-http(s) scheme or a private network address, **When** fetched, **Then** the call is rejected
- [ ] **Given** a PDF URL, **When** fetched, **Then** text is extracted or the result states `unsupported-content` with the content type

## Technical Notes

- Session id passed by the client or generated per MCP connection.
- Extraction provider (local readability or Jina Reader/Firecrawl) chosen by the decision report.

## Dependencies

### Requires
- audit-log-and-state

### Enables
- citation-verification

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| response over size limit | truncated at the limit, flag set |
