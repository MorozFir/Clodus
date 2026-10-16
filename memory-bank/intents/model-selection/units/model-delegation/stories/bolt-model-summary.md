---
id: bolt-model-summary
unit: model-delegation
intent: model-selection
status: complete
priority: should
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-delegation-run-records
implemented: true
---

# Story: bolt-model-summary

## User Story

**As a** bolt owner
**I want** a model usage summary table in `bolt.md` on completion
**So that** the bolt record shows which models did the work and at what cost

Requirement: FR-9

## Acceptance Criteria

- [ ] **Given** run records of a bolt, **When** the summary is rendered, **Then** a table stage | executor | tier | model | effort | runs | tokens | cost is placed between fixed markers
- [ ] **Given** rendering twice, **When** the summary is rendered, **Then** the content between markers is replaced, not duplicated

## Technical Notes

- Module `src/models/runs/summary.ts`; called from the bolt completion step.

## Dependencies

### Requires
- run-record-log

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| No records | table with a single 'no delegations' row |

## Out of Scope

- Charts
