---
id: launcher-and-decision-guard
unit: human-interface
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: human-interface-guards-93c27685
implemented: true
---

# Story: launcher-and-decision-guard

## User Story

**As a** maintainer of the decision guard
**I want** `xargs` long options, `coproc`, `trap`, `ssh` words and launcher forms hiding `aidlc-gate` recognised
**So that** a worker cannot reach a human-only decision

## Acceptance Criteria

- [ ] **Given** a command that hides `aidlc-gate` behind `xargs --`, `coproc`, `trap`, `ssh` words or a launcher form, **When** a worker runs it, **Then** the decision guard denies it
- [ ] **Given** the coordinator root, **When** resolved, **Then** it is never taken from a worker-writable tree
- [ ] **Given** a budget decision, **When** classified, **Then** it is not procedural; a missing verification state is answered by the strict table, not the plain table

## Technical Notes

- human-interface-autonomy f-be8eb5d37d4d and nine more.

## Dependencies

### Requires
- none

### Enables
- none
