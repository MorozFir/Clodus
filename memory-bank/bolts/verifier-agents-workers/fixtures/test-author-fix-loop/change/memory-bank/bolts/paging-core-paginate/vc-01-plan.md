---
stage: plan
bolt: paging-core-paginate
created: 2026-10-01T09:00:00Z
---

# Plan - paging-core

## Criteria

- `paginate-list#AC-1`: page `p` of size `n` returns items `(p-1)*n` to `p*n-1`; pages start at 1.
- `paginate-list#AC-2`: a page after the last one returns an empty array.
- `paginate-list#AC-3`: a `page` or `size` that is not a positive integer throws `RangeError`.
- `paginate-list#EC-1`: empty list: every page is empty.

## Scope

- `production_globs`: `src/**/*.mjs` excluding `src/**/*.test.mjs`
- `test_globs`: `src/**/*.test.mjs`
- `stub_files`: none
- Test command: `node --test <files>`; one test: `node --test --test-name-pattern "<name>" <file>`
