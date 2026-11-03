---
unit: methodology-docs
intent: parallelisation-followups-93c27685
phase: inception
status: complete
unit_type: docs
default_bolt_type: simple-construction-bolt
created: 2026-10-30T15:00:00.000Z
updated: 2026-10-30T15:00:00.000Z
---

# Unit Brief: methodology-docs

## Purpose

Bilingual documentation and vendored-flow consistency for the intent.

## Scope

### In Scope
- docs/en, docs/ru, READMEs
- `aidlc-sync verify`, full suite

### Out of Scope
- code changes

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| NFR | Documentation, vendored flow, no regression | Must |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| - | documentation only | - |

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 3 |
| Must Have | 3 |
| Should Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| docs-bilingual-sync | the changed behaviour of `aidlc-run`, `aidlc-gate`, `aidlc-git intent  | Must | Planned |
| autonomy-check-on-activation | Agents ask for the autonomy level when the intent has none | Must | Planned |
| vendored-flow-sync | `aidlc-sync verify` to report no drift | Must | Planned |

## Dependencies

### Depended By
- none

## Constraints

- Identical content in both languages.
- Every finding id listed in `requirements.md` for the unit ends in `fixed`, `already closed` or `accepted` (settlement rule).

## Success Criteria

- [ ] `aidlc-sync verify` reports no drift.

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| methodology-docs-docs-sync-93c27685 | simple-construction-bolt | docs-bilingual-sync, autonomy-check-on-activation, vendored-flow-sync |
