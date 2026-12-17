---
bolt: fetch-retry
stage: plan
---

# Plan: fetch-retry

## Criteria

- `retry-fetches#AC-1`: bounded attempts, doubling capped delays, wrapped last error.
- `retry-fetches#AC-2`: cancellation before start and during a wait.
- `retry-fetches#AC-3`: policy validation.

## Approach

`Do`, `Policy`, `Sleeper` and `SleepContext` in `internal/fetch/retry.go`; the sleeper is injected so tests do not wait.
