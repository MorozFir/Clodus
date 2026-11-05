---
id: vendored-flow-sync
unit: methodology-docs
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: methodology-docs-docs-sync-93c27685
implemented: true
---

# Story: vendored-flow-sync

## User Story

**As a** maintainer of the vendored flow
**I want** `aidlc-sync verify` to report no drift
**So that** `.specsmd/` and the integration stay consistent

## Acceptance Criteria

- [ ] **Given** the changed skills and templates, **When** `aidlc-sync verify` runs, **Then** it reports no drift
- [ ] **Given** the full test suite, typecheck and lint of `integrations/specsmd`, **When** run, **Then** all are green

## Technical Notes

- Triage against the code of the topic branch first.

## Dependencies

### Requires
- docs-bilingual-sync

### Enables
- none
