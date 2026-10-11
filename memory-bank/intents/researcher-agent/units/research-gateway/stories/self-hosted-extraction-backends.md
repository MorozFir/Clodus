---
id: self-hosted-extraction-backends
unit: research-gateway
intent: researcher-agent
status: draft
priority: must
created: 2026-10-10T13:00:00Z
assigned_bolt: research-gateway-self-hosted-backends
implemented: false
---

# Story: self-hosted-extraction-backends

## User Story

**As a** researcher agent
**I want** page fetch to use the extraction backend chosen by the decision report: local readability, Crawl4AI or Firecrawl self-hosted
**So that** pages that need JavaScript rendering are read correctly without paid services

## Acceptance Criteria

- [ ] **Given** config `research.fetch.backend` = local | crawl4ai | firecrawl with a base URL, **When** `research_fetch` runs, **Then** the selected backend extracts the main content and the result keeps the same schema and fetch-log entry
- [ ] **Given** the selected self-hosted backend is unreachable, **When** a fetch runs, **Then** it falls back to local extraction and the result records the fallback reason
- [ ] **Given** any backend, **When** a URL fails the SSRF policy of page-fetch-and-fetch-log, **Then** it is rejected before reaching the backend
- [ ] **Given** the decision report, **When** this bolt completes, **Then** only the backends it selects are implemented, each with recorded-response contract tests

## Technical Notes

- Crawl4AI (Apache-2.0) and Firecrawl self-hosted (AGPL-3.0, separate service, never linked) via their HTTP APIs.

## Dependencies

### Requires
- page-fetch-and-fetch-log
- tool-decision-report

### Enables
- self-hosted-services-selection

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| backend returns content for a different final URL | final URL is taken from the backend response and checked by the SSRF policy |
