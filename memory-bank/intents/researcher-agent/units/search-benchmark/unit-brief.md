---
unit: search-benchmark
intent: researcher-agent
phase: inception
status: complete
unit_type: cli
default_bolt_type: spike-bolt
created: 2026-10-09T12:40:00.000Z
updated: 2026-10-10T13:00:00.000Z
---

# Unit Brief: search-benchmark

## Purpose

Measure candidate search tools per source class and record which tools justify their use (accuracy, citations, freshness, cost, latency).

## Scope

### In Scope
- Benchmark question set with references
- Standalone benchmark harness
- Scoring method with LLM judge and spot-check
- Benchmark runs per source class
- Search tool decision report

### Out of Scope
- Production adapters (research-gateway)
- Continuous benchmarking in CI

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-1 | Search tool evaluation benchmark | Must |
| FR-2 | Tool decision record | Must |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 6 |
| Must Have | 6 |
| Should Have | 0 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| benchmark-question-set | Benchmark question set with references | Must | Planned |
| benchmark-harness | Standalone benchmark harness | Must | Planned |
| benchmark-scoring | Scoring method with LLM judge and spot-check | Must | Planned |
| free-candidate-set | Free and self-hosted candidate set | Must | Planned |
| benchmark-runs | Benchmark runs per source class | Must | Planned |
| tool-decision-report | Search tool decision report | Must | Planned |

---

## Dependencies

### Depends On
- None

### Depended By
- research-gateway

---

## Technical Context

Separate Go module `bench/search/` with minimal clients; results and report under the intent `research/` directory.

---

## Constraints

- Bilingual comments, no agent wording in code, comments or commits (CLAUDE.md §1, §5).
- Each bolt changes only its `owned_paths`.
- Code and tests written by Sonnet workers (`executor: sonnet`) under Orca orchestration.

---

## Success Criteria

- [ ] All acceptance criteria of the stories met
- [ ] Gates and verification loop of the bolt type passed
- [ ] Assigned requirements traced to stories

---

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| search-benchmark-harness | spike-bolt | benchmark-question-set, benchmark-harness, benchmark-scoring |
| search-benchmark-decision | spike-bolt | free-candidate-set, benchmark-runs, tool-decision-report |
