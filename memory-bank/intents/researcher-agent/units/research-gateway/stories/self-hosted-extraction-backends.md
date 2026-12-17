---
id: self-hosted-extraction-backends
unit: research-gateway
intent: researcher-agent
status: complete
priority: must
created: 2026-10-10T13:00:00.000Z
assigned_bolt: research-gateway-self-hosted-backends
implemented: true
---

# Story: self-hosted-extraction-backends

## User Story

**As a** researcher agent
**I want** the self-hosted SearXNG provider and local page extraction selected by the decision report
**So that** web, docs and papers search work without any key and page text is extracted without extra services

## Acceptance Criteria

- [ ] **Given** a configured SearXNG base URL with JSON output enabled, **When** web, docs or papers search routes to `searxng`, **Then** results carry URL, title, snippet and provider id; recorded-response contract tests cover success, empty result and HTTP errors
- [ ] **Given** SearXNG returns HTTP 429 or is unreachable, **When** called, **Then** the router fallback rules apply and the failure reason is recorded
- [ ] **Given** `clodus setup --check` or a health probe, **When** SearXNG lacks the JSON format, **Then** the provider is reported as misconfigured with an actionable message
- [ ] **Given** default config, **When** generated, **Then** the per-class order equals the decision report (web: searxng; docs: deepwiki, context7, searxng; code: deepwiki, github-search; papers: arxiv, searxng) and page extraction is local

## Technical Notes

- Decision report: `memory-bank/intents/researcher-agent/research/search-tool-decision.md` sections 4, 5, 9.
- Crawl4AI and Firecrawl are not implemented in the first release.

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
