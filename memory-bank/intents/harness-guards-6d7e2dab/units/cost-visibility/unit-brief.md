---
unit: cost-visibility
intent: harness-guards-6d7e2dab
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-11-06T15:43:38.000Z
updated: 2026-11-06T15:43:38.000Z
---

# Unit Brief: cost-visibility

## Purpose

Make spending of a bolt visible without stopping it.

## Scope

### In Scope
- threshold in `memory-bank/execution.yaml`
- event and warning (FR-7)
- cache hit rate and TTL split (FR-8)

### Out of Scope
- stopping a bolt on cost (developer decision)

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-7 | Cost warning per bolt | Should |
| FR-8 | Cache metrics in the cost report | Could |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| CostWarning | one crossing of the threshold | bolt, threshold, cost_usd, unknown_runs |

## Enforcement

No restriction is introduced.

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 2 |
| Must Have | 0 |
| Should Have | 1 |
| Could Have | 1 |

### Stories
- [ ] **bolt-cost-warning**: a warning when a bolt crosses its threshold - Should - Planned
- [ ] **cache-metrics-report**: cache hit rate in the report - Could - Planned
