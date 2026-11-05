---
id: git-finish-checks-and-scans
unit: git-model
intent: parallelisation-followups-93c27685
status: complete
priority: should
created: 2026-10-30T15:00:00.000Z
assigned_bolt: git-model-residuals-93c27685
implemented: true
---

# Story: git-finish-checks-and-scans

## User Story

**As a** coordinator finishing an intent
**I want** finish checks and scans to see unmerged `bolt/<id>` branches and legacy bolts
**So that** nothing unmerged is finished silently

## Acceptance Criteria

- [ ] **Given** an unmerged `bolt/<id>` branch, **When** `intent finish` runs its checks, **Then** it is reported and blocks
- [ ] **Given** bolts of legacy unhashed intents, **When** the fail-closed scans run, **Then** they are included, not skipped
- [ ] **Given** legacy branch names, **When** matched, **Then** the match is exact

## Technical Notes

- FR-8; git-model-branches / -integration / -migration findings; several are expected already closed - name the closing test.

## Dependencies

### Requires
- none

### Enables
- none
