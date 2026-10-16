---
id: benchmark-scoring
unit: search-benchmark
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: search-benchmark-harness
implemented: true
---

# Story: benchmark-scoring

## User Story

**As a** maintainer choosing search tools
**I want** each result scored on accuracy/completeness, citation correctness, freshness, cost and latency by a documented method
**So that** the decision is based on comparable numbers

## Acceptance Criteria

- [ ] **Given** a run, **When** scoring runs, **Then** an LLM judge rates the answer synthesized from each tool result against the reference answer on a documented 0-3 rubric and stores rationale per item
- [ ] **Given** returned URLs, **When** citation correctness is scored, **Then** each URL is fetched and the claim-supporting snippet is checked automatically; the score is the share of supporting URLs
- [ ] **Given** scored results, **When** the spot-check sheet is generated, **Then** at least 20 % of judgements per class are sampled for human review and the agreement rate is computed after review
- [ ] **Given** results, **When** aggregated, **Then** per tool and class: mean accuracy, citation correctness, freshness, cost per query and p95 latency are written to a summary table

## Technical Notes

- Answer synthesis uses the same model and prompt for all tools so only the tool varies.

## Dependencies

### Requires
- benchmark-harness

### Enables
- benchmark-runs

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| judge agreement below 80 % | rubric revised and rescored before the decision |
