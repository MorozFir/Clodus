---
id: paid-provider-adapters
unit: research-gateway
intent: researcher-agent
status: draft
priority: must
created: 2026-10-09T12:40:00Z
assigned_bolt: research-gateway-paid-providers
implemented: false
---

# Story: paid-provider-adapters

## User Story

**As a** developer who chose paid providers
**I want** adapters for the paid providers that passed the decision threshold
**So that** paid tools can be enabled in setup when they justify their cost

## Acceptance Criteria

- [ ] **Given** the decision report, **When** this bolt completes, **Then** every selected paid provider has an adapter with cost model and recorded-response contract tests
- [ ] **Given** a paid adapter, **When** its key is absent, **Then** it is disabled and never called
- [ ] **Given** a candidate rejected by the report, **When** the code is inspected, **Then** no adapter exists for it

## Technical Notes

- None

## Dependencies

### Requires
- provider-port-and-registry
- tool-decision-report
- budget-limits-and-spend-report

### Enables
- third-party-provider-selection

## Edge Cases

- Covered by the acceptance criteria
