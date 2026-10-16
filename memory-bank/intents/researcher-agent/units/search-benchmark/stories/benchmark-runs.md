---
id: benchmark-runs
unit: search-benchmark
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00Z
assigned_bolt: search-benchmark-decision
implemented: true
---

# Story: benchmark-runs

## User Story

**As a** maintainer choosing search tools
**I want** the harness executed for all classes and candidates with results committed
**So that** the decision report has complete data

## Acceptance Criteria

- [x] **Given** the harness and question set, **When** runs execute, **Then** every candidate is run or excluded with reason for each applicable class, in parallel per class
- [x] **Given** finished runs, **When** committed, **Then** raw results, scores, spot-check sheet with human verdicts and summary are under `research/benchmark/results/<run-id>/`
- [x] **Given** the free candidate set, **When** run, **Then** no paid endpoint is called (asserted from the run log) and per-provider request counts stay within published rate limits

## Technical Notes

- Classes run as parallel Orca workers (one per class).
- Trial keys supplied by the developer via env; never committed.

## Dependencies

### Requires
- benchmark-question-set
- benchmark-harness
- benchmark-scoring
- free-candidate-set

### Enables
- tool-decision-report

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| a provider is down during the run | rerun that provider only; both attempts recorded |
