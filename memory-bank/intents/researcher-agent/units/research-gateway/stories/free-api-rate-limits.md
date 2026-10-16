---
id: free-api-rate-limits
unit: research-gateway
intent: researcher-agent
status: complete
priority: should
created: 2026-10-10T13:00:00.000Z
assigned_bolt: research-gateway-rate-limits
implemented: true
---

# Story: free-api-rate-limits

## User Story

**As a** developer using free public APIs
**I want** client-side throttling and optional daily quotas per provider
**So that** free APIs never ban or throttle the toolkit

## Acceptance Criteria

- [ ] **Given** a provider with `rate` N requests per interval, **When** calls exceed it, **Then** they wait up to `max_wait` and otherwise the provider is skipped as by FR-5 with reason `rate-limit`
- [ ] **Given** a daily `quota` for a provider, **When** it is exhausted, **Then** the provider is skipped with reason `quota` until the next UTC day; counts persist in `.clodus/state.db`
- [ ] **Given** guard and rate-limit decorators, **When** a provider attempt is retried after HTTP 429, **Then** both decorators run again before the retry
- [ ] **Given** default config, **When** generated, **Then** it contains the published limits of each free API selected by the decision report

## Technical Notes

- Decorator registered through the router decorator mechanism of research-gateway-routing.

## Dependencies

### Requires
- class-routing-and-fallback
- audit-log-and-state

### Enables
- provider-usage-report

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| two clodus processes share a quota | counts are updated atomically in state.db |
