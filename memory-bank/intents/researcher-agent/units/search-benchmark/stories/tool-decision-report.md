---
id: tool-decision-report
unit: search-benchmark
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00Z
assigned_bolt: search-benchmark-decision
implemented: true
---

# Story: tool-decision-report

## User Story

**As a** maintainer choosing search tools
**I want** a report with the decision matrix, selected primary and fallback tools and free baseline per class
**So that** gateway construction implements only tools that justify their use

## Acceptance Criteria

- [x] **Given** the summary, **When** the report is written, **Then** it contains per class a decision matrix with all metrics, the scoring method and the agreement rate
- [x] **Given** a public API, **When** selected over the best self-hosted candidate of its class, **Then** it exceeds it by at least 10 percentage points on accuracy or citation correctness, shown in the matrix; operational weight of self-hosted services is listed
- [x] **Given** each rejected candidate, **When** listed, **Then** a written reason is given
- [x] **Given** the report, **When** finished, **Then** it states the default provider order per class and the list of adapters to implement, consumed by provider bolts

## Technical Notes

- Path: `memory-bank/intents/researcher-agent/research/search-tool-decision.md`.

## Dependencies

### Requires
- benchmark-runs

### Enables
- keyless-baseline-providers
- self-hosted-extraction-backends

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| a class has no free candidate meeting a minimum accuracy | gap documented in the report and docs; no paid fallback |
