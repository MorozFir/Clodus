---
id: running-bolt-snapshot
unit: verification-gate
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: verification-gate-single-review-93c27685
implemented: true
---

# Story: running-bolt-snapshot

## User Story

**As a** coordinator with a bolt started before this change
**I want** a running bolt to keep its loop snapshot
**So that** an in-flight bolt finishes under the rules it was initialised with

## Acceptance Criteria

- [ ] **Given** a bolt whose `verification/state.json` snapshot holds the old loop limits, **When** the new `aidlc-gate` runs, **Then** it finishes the bolt under the snapshot (rounds, extra round) and never applies the single-round rule to it
- [ ] **Given** a bolt initialised after the change, **When** its snapshot is written, **Then** it carries the single-round settings and a version marker that selects the new rule

## Technical Notes

- Test with a fixture state file of the old shape under `testdata/verification-gate-single-review-93c27685/`.

## Dependencies

### Requires
- single-review-enforcement

### Enables
- none
