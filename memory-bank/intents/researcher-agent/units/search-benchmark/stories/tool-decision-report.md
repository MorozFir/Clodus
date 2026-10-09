---
id: tool-decision-report
unit: search-benchmark
intent: researcher-agent
status: draft
priority: must
created: 2026-10-09T12:40:00Z
assigned_bolt: search-benchmark-decision
implemented: false
---

# Story: tool-decision-report

## User Story

**As a** maintainer choosing search tools
**I want** a report with the decision matrix, selected primary and fallback tools and free baseline per class
**So that** gateway construction implements only tools that justify their use

## Acceptance Criteria

- [ ] **Given** the summary, **When** the report is written, **Then** it contains per class a decision matrix with all metrics, the scoring method and the agreement rate
- [ ] **Given** a paid tool, **When** selected, **Then** it exceeds the free baseline of its class by at least 10 percentage points on accuracy or citation correctness, shown in the matrix
- [ ] **Given** each rejected candidate, **When** listed, **Then** a written reason is given
- [ ] **Given** the report, **When** finished, **Then** it states the default provider order per class and the list of adapters to implement, consumed by provider bolts

## Technical Notes

- Path: `memory-bank/intents/researcher-agent/research/search-tool-decision.md`.

## Dependencies

### Requires
- benchmark-runs

### Enables
- keyless-baseline-providers
- paid-provider-adapters

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| a class has no keyless candidate meeting a minimum accuracy | class marked paid-only; documented |
