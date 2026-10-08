---
id: index-chunks
unit: core
intent: workspace
status: ready
priority: must
---

# Story: index-chunks

## User Story

**As a** member searching the workspace
**I want** imported documents embedded and stored in the vector index
**So that** semantic search finds them

## Acceptance Criteria

- [ ] **AC-1**: **Given** N chunks, **When** they are indexed, **Then** the provider is called in batches of 16 and each chunk is stored with the vector computed for its own text
- [ ] **AC-2**: **Given** no chunks, **When** indexing runs, **Then** neither the provider nor the store is called

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| provider rate limit or outage | the indexing run reports the failure; stored vectors always come from the provider |
