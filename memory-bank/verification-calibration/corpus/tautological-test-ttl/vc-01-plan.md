---
bolt: render-cache-ttl
stage: plan
---

# Plan: render-cache-ttl

## Criteria

- `cache-ttl#AC-1`: fresh entries return their value.
- `cache-ttl#AC-2`: an entry exactly TTL old is expired.
- `cache-ttl#AC-3`: custom TTL.

## Approach

`isExpired` and `freshValue` in `src/cache/ttl.ts`.
