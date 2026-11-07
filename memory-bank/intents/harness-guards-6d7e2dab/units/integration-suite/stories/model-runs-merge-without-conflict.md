---
id: model-runs-merge-without-conflict
unit: integration-suite
intent: harness-guards-6d7e2dab
status: complete
priority: should
created: 2026-11-06T18:57:22.000Z
assigned_bolt: integration-suite-hardening-6d7e2dab
implemented: true
---

# Story: model-runs-merge-without-conflict

## User Story

**As a** a coordinator
**I want** run records merged without a conflict
**So that** `aidlc-run finish` needs no manual resolution

## Acceptance Criteria

- [ ] **Given** run records appended on the topic and on the bolt branch, **When** `aidlc-run finish` integrates, **Then** no conflict stops it and all records stay

## Technical Notes

- Both bolts of this intent stopped with exit 6 on this file. `merge=union` in `.gitattributes` is one option.

## Dependencies

### Requires
- none

### Enables
- none
