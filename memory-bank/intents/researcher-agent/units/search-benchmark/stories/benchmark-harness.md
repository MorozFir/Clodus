---
id: benchmark-harness
unit: search-benchmark
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: search-benchmark-harness
implemented: true
---

# Story: benchmark-harness

## User Story

**As a** maintainer choosing search tools
**I want** a harness that runs each candidate tool on each applicable question and records raw results
**So that** results are reproducible and comparable across tools

## Acceptance Criteria

- [ ] **Given** a candidate with an HTTP API and its key in env, **When** the harness runs a class, **Then** for each question it stores the query, returned items (URL, title, snippet), raw response hash, latency and estimated cost as JSON lines
- [ ] **Given** a candidate exposed only as an MCP server (DeepWiki, Context7), **When** the harness runs, **Then** it calls the server as an MCP client and records results in the same format
- [ ] **Given** a candidate without a key or not applicable to a class, **When** the harness runs, **Then** it records an exclusion with reason instead of results
- [ ] **Given** the built-in `WebSearch`/`WebFetch`, **When** benchmarked, **Then** results are captured from a scripted client session and stored in the same format, marked `reference-only`
- [ ] **Given** the same inputs, **When** the harness is rerun, **Then** the output files have the same schema and the run id differs

## Technical Notes

- Separate Go module `bench/search/` (not part of the `clodus` binary); minimal HTTP clients per candidate.
- Candidates: SearXNG, Tavily, Exa, Brave Search, Perplexity Sonar, Serper, Jina Reader, Firecrawl, Context7, DeepWiki, GitHub Search, arXiv, OpenAlex, Semantic Scholar, built-in tools.

## Dependencies

### Requires
- None

### Enables
- benchmark-runs

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| provider returns HTTP 429 | one retry with backoff, then recorded as error |
| response larger than limit | truncated, flag recorded |
