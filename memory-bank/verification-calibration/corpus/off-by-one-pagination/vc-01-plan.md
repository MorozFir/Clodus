---
bolt: list-pagination
stage: plan
---

# Plan: list-pagination

## Criteria

- `paginate-lists#AC-1`: 1-based page slicing.
- `paginate-lists#AC-2`: `totalPages` and `hasNext`.
- `paginate-lists#AC-3`: size cap and validation of `page`.

## Approach

Pure function `paginate` in `src/api/paginate.ts`, used by the list handlers.
