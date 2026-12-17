---
id: bolt-cost-warning
unit: cost-visibility
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T15:43:38.000Z
assigned_bolt: cost-visibility-reporting-6d7e2dab
implemented: true
---

# Story: bolt-cost-warning

## User Story

**As a** a developer
**I want** a warning when a bolt crosses its threshold
**So that** unattended spending is visible

## Acceptance Criteria

- [ ] **Given** `cost.warn_usd_per_bolt` is unset, **When** the threshold resolves, **Then** it is 20
- [ ] **Given** run records above the threshold, **When** the cost is evaluated, **Then** one event per bolt is written and `aidlc-run status` warns
- [ ] **Given** a bolt on Orca, **When** the threshold is crossed, **Then** the notification carries the warning
- [ ] **Given** a run with an unknown price, **When** the cost is shown, **Then** it is reported as unknown, not zero
- [ ] **Given** a crossing, **When** it is reported, **Then** no bolt stops

## Technical Notes

- Evaluate at run record capture; state that subscription usage is notional.

## Dependencies

### Requires
- none

### Enables
- none
