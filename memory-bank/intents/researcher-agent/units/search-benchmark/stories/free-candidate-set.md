---
id: free-candidate-set
unit: search-benchmark
intent: researcher-agent
status: complete
priority: must
created: 2026-10-10T13:00:00Z
assigned_bolt: search-benchmark-decision
implemented: true
---

# Story: free-candidate-set

## User Story

**As a** maintainer choosing search tools
**I want** the benchmark limited to free candidates, with self-hosted services runnable locally
**So that** the decision only considers tools that cost nothing

## Acceptance Criteria

- [x] **Given** the harness, **When** a run starts, **Then** only these candidates are eligible: SearXNG, Crawl4AI, Firecrawl self-hosted, local extraction, arXiv, OpenAlex, Crossref, GitHub API, DeepWiki, Context7 free tier; built-in WebSearch/WebFetch stay reference-only; other clients are excluded with reason `out-of-scope-paid`, Semantic Scholar with reason `excluded-by-developer`
- [x] **Given** `bench/search/deploy/compose.yaml`, **When** `docker compose up` runs, **Then** SearXNG (JSON enabled), Crawl4AI and Firecrawl self-hosted start locally and pass health checks
- [x] **Given** the Crossref and Crawl4AI clients, **When** tested, **Then** recorded-fixture tests pass without network; Firecrawl uses a configurable base URL
- [x] **Given** fixtures that were synthetic, **When** live runs happen, **Then** they are re-recorded from real responses and parsers fixed where shapes differ

## Technical Notes

- Free keys only via ~/.config/clodus/bench.env (CONTEXT7_API_KEY, OPENALEX_API_KEY optional); GITHUB_TOKEN from gh auth token at run time.

## Dependencies

### Requires
- benchmark-harness

### Enables
- benchmark-runs

## Edge Cases

- Covered by the acceptance criteria
