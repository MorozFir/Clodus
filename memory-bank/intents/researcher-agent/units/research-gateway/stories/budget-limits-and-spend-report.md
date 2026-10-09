---
id: budget-limits-and-spend-report
unit: research-gateway
intent: researcher-agent
status: draft
priority: should
created: 2026-10-09T12:40:00Z
assigned_bolt: research-gateway-budget
implemented: false
---

# Story: budget-limits-and-spend-report

## User Story

**As a** developer paying for search APIs
**I want** per-session and per-month limits per provider and a spend report
**So that** no unexpected bills

## Acceptance Criteria

- [ ] **Given** a monthly limit of X for provider p and accumulated spend near X, **When** a call would exceed it, **Then** p is skipped with reason `budget` and the next provider serves
- [ ] **Given** calls, **When** they complete, **Then** spend is accumulated in `state.db` per provider, session and calendar month (UTC)
- [ ] **Given** `clodus research spend --json`, **When** run, **Then** it lists spend and limits per provider for the current month and session

## Technical Notes

- None

## Dependencies

### Requires
- provider-cost-estimate
- audit-log-and-state

### Enables
- paid-provider-adapters

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| clock moves to a new month | new month starts at zero; previous month kept |
