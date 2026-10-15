---
id: cost-quality-report
unit: model-delegation
intent: model-selection
status: complete
priority: should
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-run-records
implemented: true
---

# Story: cost-quality-report

## User Story

**As a** project maintainer
**I want** `aidlc-models report [--bolt|--intent] [--baseline <tier>]`
**So that** I can compare cost and quality against a baseline

Requirement: FR-10

## Acceptance Criteria

- [ ] **Given** fixture records and a price table, **When** report runs, **Then** cost per stage, tier and model and quality signals (gate results, rounds, escalations, confirmed findings) are printed
- [ ] **Given** `--baseline deep`, **When** report runs, **Then** recorded tokens are repriced at the first `deep` candidate and the difference is shown
- [ ] **Given** records without usage, **When** report runs, **Then** they are listed as 'usage unknown' and excluded from totals

## Technical Notes

- Module `src/models/report/**`; quality signals read from `verification/` ledger files.

## Dependencies

### Requires
- run-record-log

### Enables
- measurement-procedure

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Model missing from price table | cost 'unknown' for those rows |

## Out of Scope

- Currency conversion
