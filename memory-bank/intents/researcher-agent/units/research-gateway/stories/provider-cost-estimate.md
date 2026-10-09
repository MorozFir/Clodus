---
id: provider-cost-estimate
unit: research-gateway
intent: researcher-agent
status: draft
priority: should
created: 2026-10-09T12:40:00Z
assigned_bolt: research-gateway-budget
implemented: false
---

# Story: provider-cost-estimate

## User Story

**As a** developer paying for search APIs
**I want** an estimated cost on every paid provider call
**So that** spend is visible per call

## Acceptance Criteria

- [ ] **Given** a provider cost model (per request, per result or per page) in its adapter metadata, **When** a call completes, **Then** the result includes the estimated cost in USD with the model id
- [ ] **Given** a config override of a price, **When** cost is estimated, **Then** the override is used
- [ ] **Given** a keyless provider, **When** called, **Then** estimated cost is 0

## Technical Notes

- None

## Dependencies

### Requires
- class-routing-and-fallback

### Enables
- budget-limits-and-spend-report

## Edge Cases

- Covered by the acceptance criteria
