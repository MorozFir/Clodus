---
unit: process-metrics
intent: parallelisation-followups-93c27685
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-30T15:00:00.000Z
updated: 2026-10-30T15:00:00.000Z
---

# Unit Brief: process-metrics

## Purpose

Question latency from real events and accuracy fixes of `aidlc-metrics`.

## Scope

### In Scope
- question events end to end (FR-10)
- deferred accuracy defects (FR-10)

### Out of Scope
- new metrics

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-10 | Question metrics and metrics accuracy | Should |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| QuestionRecord | shown/answered pair | id, shown_at, answered_at |

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 2 |
| Must Have | 0 |
| Should Have | 2 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| question-events-end-to-end | questions asked through `aidlc-run ask`/`inbox`/`answer` to appear as  | Should | Planned |
| metrics-accuracy-fixes | swallowed errors, local-time parsing, shallow clone refusal and the ot | Should | Planned |

## Dependencies

### Depended By
- `methodology-docs`: documentation

## Constraints

- Reader and writer share one record schema.
- Every finding id listed in `requirements.md` for the unit ends in `fixed`, `already closed` or `accepted` (settlement rule).

## Success Criteria

- [ ] `aidlc-metrics intent` shows question latency after an ask/answer cycle.

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| process-metrics-questions-93c27685 | tdd-verified-construction-bolt | question-events-end-to-end, metrics-accuracy-fixes |
