---
id: git-integration-robustness
unit: git-model
intent: parallelisation-followups-93c27685
status: complete
priority: should
created: 2026-10-30T15:00:00.000Z
assigned_bolt: git-model-residuals-93c27685
implemented: true
---

# Story: git-integration-robustness

## User Story

**As a** coordinator integrating isolated bolts
**I want** integrate of isolated bolts tested and its reads bounded
**So that** refusals name the real cause

## Acceptance Criteria

- [ ] **Given** an isolated bolt, **When** `integrate` runs in a test, **Then** the merge commit and trailer are verified
- [ ] **Given** a long integration history, **When** read, **Then** the read is bounded
- [ ] **Given** an identifier-named file in a directory path, **When** scanned, **Then** ENOTDIR does not surface; the deciding record is chosen deterministically, not by worktree order; refusal reasons name the real cause
- [ ] **Given** the FR-8 findings, **When** the unit is settled, **Then** every listed finding id ends in exactly one of `fixed` (a repro test that failed before passes after), `already closed` (the closing test is named) or `accepted` (documented limit with rationale), recorded in the implementation notes of the owning bolt

## Technical Notes

- Triage against the code of the topic branch first.

## Dependencies

### Requires
- git-finish-checks-and-scans

### Enables
- none
