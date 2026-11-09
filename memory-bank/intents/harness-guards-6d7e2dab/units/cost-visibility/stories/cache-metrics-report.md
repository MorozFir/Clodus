---
id: cache-metrics-report
unit: cost-visibility
intent: harness-guards-6d7e2dab
status: complete
priority: could
created: 2026-11-06T15:43:38.000Z
assigned_bolt: cost-visibility-reporting-6d7e2dab
implemented: true
---

# Story: cache-metrics-report

## User Story

**As a** a developer
**I want** cache hit rate in the report
**So that** I can see whether prompts reuse the cache

## Acceptance Criteria

- [ ] **Given** run records with cache tokens, **When** `aidlc-models report` runs, **Then** the hit rate per model and stage is printed
- [ ] **Given** records with a TTL split, **When** the report runs, **Then** writes are split by TTL
- [ ] **Given** a record without a split, **When** the report runs, **Then** it is shown as unknown and the factor 1.25 applies only to it

## Technical Notes

- none

## Dependencies

### Requires
- none

### Enables
- none
