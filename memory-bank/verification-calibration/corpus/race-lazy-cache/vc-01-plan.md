---
bolt: page-render-cache
stage: plan
---

# Plan: page-render-cache

## Criteria

- `rendered-page-cache#AC-1`: render once, reuse.
- `rendered-page-cache#AC-2`: invalidation.
- `rendered-page-cache#AC-3`: load errors are returned, not cached.

## Approach

`Cache` in `internal/render/cache.go`, one instance created at startup and passed to every handler.
