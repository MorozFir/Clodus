---
id: class-routing-and-fallback
unit: research-gateway
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-gateway-routing
implemented: true
---

# Story: class-routing-and-fallback

## User Story

**As a** researcher agent
**I want** calls routed to the first enabled provider of the class and fallen back on failure
**So that** one failing or exhausted provider does not stop research

## Acceptance Criteria

- [ ] **Given** order [a, b] for class web and both enabled, **When** a succeeds, **Then** the result names `a` as served_by and lists no failures
- [ ] **Given** a fails with error, timeout, HTTP 429 after one retry, quota exhaustion or empty result, **When** called, **Then** b serves and the result lists a with the reason
- [ ] **Given** all providers fail, **When** called, **Then** the tool returns `isError: true` listing each provider and reason
- [ ] **Given** a decorator registered for the router (guard, budget), **When** a call is routed, **Then** decorators run in registration order before each provider attempt

## Technical Notes

- Default order loaded from config; defaults generated from the decision report in provider bolts.

## Dependencies

### Requires
- provider-port-and-registry

### Enables
- outbound-secret-guard
- budget-limits-and-spend-report

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| provider exceeds timeout | attempt cancelled via context; next provider tried |
