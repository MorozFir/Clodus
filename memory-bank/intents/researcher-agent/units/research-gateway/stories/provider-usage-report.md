---
id: provider-usage-report
unit: research-gateway
intent: researcher-agent
status: complete
priority: should
created: 2026-10-10T13:00:00.000Z
assigned_bolt: research-gateway-rate-limits
implemented: true
---

# Story: provider-usage-report

## User Story

**As a** developer
**I want** `clodus research usage --json` showing requests per provider
**So that** limits and provider health are visible

## Acceptance Criteria

- [ ] **Given** calls in the current day and session, **When** `clodus research usage --json` runs, **Then** it lists per provider: requests today, requests this session, configured rate and quota, last failure reason

## Technical Notes

- None

## Dependencies

### Requires
- free-api-rate-limits

### Enables
- None

## Edge Cases

- Covered by the acceptance criteria
