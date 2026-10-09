---
id: benchmark-question-set
unit: search-benchmark
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: search-benchmark-harness
implemented: true
---

# Story: benchmark-question-set

## User Story

**As a** maintainer choosing search tools
**I want** a fixed set of research questions per source class with reference answers and sources
**So that** every candidate tool is judged against the same ground truth

## Acceptance Criteria

- [ ] **Given** the question set, **When** it is inspected, **Then** each of the classes web, docs, code, papers has at least 8 questions (32 total) stored as YAML with id, class, question, reference answer, reference sources and as-of date
- [ ] **Given** each class, **When** questions are listed, **Then** they cover at least: version-specific facts, recent events (newer than 6 months), comparison questions and questions with a single authoritative source
- [ ] **Given** a question, **When** its reference sources are opened, **Then** each source supports the reference answer (checked by the developer, recorded as `verified_by`)

## Technical Notes

- Questions drawn from real Clodus needs (Go libraries, MCP, Qdrant, mem0, AI-DLC) plus neutral topics.
- Stored at `memory-bank/intents/researcher-agent/research/benchmark/questions/`.

## Dependencies

### Requires
- None

### Enables
- benchmark-runs

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| reference answer changes over time | `as_of` date recorded; freshness scored relative to it |
