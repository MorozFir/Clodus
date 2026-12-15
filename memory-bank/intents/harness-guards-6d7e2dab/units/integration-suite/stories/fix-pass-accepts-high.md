---
id: fix-pass-accepts-high
unit: integration-suite
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T18:57:22.000Z
assigned_bolt: integration-suite-hardening-6d7e2dab
implemented: true
---

# Story: fix-pass-accepts-high

## User Story

**As a** a developer
**I want** any confirmed high or critical finding eligible for the fix pass
**So that** a real defect is fixed inside its bolt

## Acceptance Criteria

- [ ] **Given** a confirmed high finding of any category, **When** `aidlc-gate fix-pass` runs, **Then** it is accepted
- [ ] **Given** a medium finding that is not `ac-not-met`, **When** `aidlc-gate fix-pass` runs, **Then** it is refused as before

## Technical Notes

- `gate/loop/commands-fix-pass.ts`; update `docs/*/verification/loop.md` in `guards-docs-sync`.

## Dependencies

### Requires
- none

### Enables
- none
