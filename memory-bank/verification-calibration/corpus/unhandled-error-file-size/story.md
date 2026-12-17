---
id: indexing-budget
unit: core
intent: workspace
status: ready
priority: should
---

# Story: indexing-budget

## User Story

**As an** operator of the indexer
**I want** a run refused when its files exceed a byte budget
**So that** a mistaken path does not index gigabytes

## Acceptance Criteria

- [ ] **AC-1**: **Given** a list of files, **When** `TotalSize` is called, **Then** it returns the sum of their sizes in bytes
- [ ] **AC-2**: **Given** files larger in total than `MaxBytes`, **When** `CheckBudget` is called, **Then** it returns `ErrBudgetExceeded`; at or below the limit it returns nil

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| a file is deleted between listing and the budget check | the run is not started |
| empty list | size 0, budget passes |
