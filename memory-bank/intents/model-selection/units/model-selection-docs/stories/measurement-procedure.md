---
id: measurement-procedure
unit: model-selection-docs
intent: model-selection
status: complete
priority: should
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-selection-docs-guide
implemented: true
---

# Story: measurement-procedure

## User Story

**As a** project maintainer
**I want** a documented procedure to measure cost and quality against the all-`deep` baseline on a reference bolt set
**So that** the business goals of the intent can be checked in Operations

Requirement: FR-13

## Acceptance Criteria

- [ ] **Given** the procedure in both languages, **When** it is read, **Then** it names the reference bolts, the two assignments (all-`deep`, defaults), the worktree setup, the `report --baseline deep` command and the pass thresholds (cost -25%, recall not lower)

## Technical Notes

- Execution belongs to Operations.

## Dependencies

### Requires
- cost-quality-report

### Enables
- None

## Out of Scope

- Running the measurement
