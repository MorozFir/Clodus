---
id: rendered-page-cache
unit: core
intent: workspace
status: ready
priority: should
---

# Story: rendered-page-cache

## User Story

**As a** reader of the wiki
**I want** rendered pages cached between requests
**So that** popular pages load quickly

## Acceptance Criteria

- [ ] **AC-1**: **Given** a page requested several times, **When** `Cache.Page` is called, **Then** the source is loaded and rendered once and the same HTML is returned
- [ ] **AC-2**: **Given** a cached page that was edited, **When** `Invalidate` is called, **Then** the next request renders the new source
- [ ] **AC-3**: **Given** a load error, **When** `Cache.Page` is called, **Then** the error is returned and nothing is cached

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| many HTTP handlers request and invalidate pages at the same time | the cache is shared by all handlers and stays consistent |
