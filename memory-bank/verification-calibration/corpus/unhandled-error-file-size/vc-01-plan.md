---
bolt: index-byte-budget
stage: plan
---

# Plan: index-byte-budget

## Criteria

- `indexing-budget#AC-1`: sum of file sizes.
- `indexing-budget#AC-2`: `ErrBudgetExceeded` above the limit.

## Approach

`TotalSize` and `CheckBudget` in `internal/index/budget.go`; the indexer calls `CheckBudget` before reading files.
