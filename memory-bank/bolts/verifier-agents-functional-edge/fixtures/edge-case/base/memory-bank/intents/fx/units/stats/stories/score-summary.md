---
id: score-summary
unit: stats
intent: fx
status: in-progress
priority: must
---

# Story: score-summary

## User Story

**As a** league organizer
**I want** a one-line summary of a round's scores
**So that** I can post results quickly

## Acceptance Criteria

- [ ] **AC-1**: **Given** the scores of a round as `{ player, points }` entries, **When** `summarize` is called, **Then** it returns `count`, the arithmetic `mean` of `points` rounded to two decimals, and `top`, the player with the most points
- [ ] **AC-2**: **Given** a summary, **When** `formatSummary` is called, **Then** it returns `n=<count> mean=<mean with two decimals> top=<player>`

## Edge Cases

| Ref | Scenario | Expected Behavior |
|-----|----------|-------------------|
| EC-1 | Negative points (penalties) | allowed; included in the mean as they are |
| EC-2 | Two players share the most points | the one listed first in the input is `top` |
