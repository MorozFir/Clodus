---
stage: test
bolt: paging-core-paginate
created: 2026-10-01T09:30:00Z
---

# Test Plan - paging-core

## Summary

One test file with five tests; the middle and last pages are table-driven. No stubs.

## Tests

- `src/paginate.test.mjs` - first, middle and last page, page after the last, negative size

## Stubs

None.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "paginate-list#AC-1": { tests: ["src/paginate.test.mjs::paginate > returns the first page", "src/paginate.test.mjs::paginate > returns page 2", "src/paginate.test.mjs::paginate > returns page 3"] }
  "paginate-list#AC-2": { tests: ["src/paginate.test.mjs::paginate > returns an empty array beyond the last page"] }
  "paginate-list#AC-3": { tests: ["src/paginate.test.mjs::paginate > rejects a negative size"] }
  "paginate-list#EC-1": { manual: "covered by AC-2 behaviour; reviewed at CP-C" }
properties: []
extensions: {}
```

## Properties

None.

## Manual Criteria

- `paginate-list#EC-1`: follows from AC-2 for an empty list; reviewed at CP-C.

## Extensions

None yet.
