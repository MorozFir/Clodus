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
- `src/paginate.findings.test.mjs` - fix loop round 1 repros: size 0, page 0 and page -1 (table-driven)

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
extensions:
  "f-0c4e7a1b9d23": { tests: ["src/paginate.findings.test.mjs::paginate > rejects size 0"], epoch: 2 }
  "f-7b2d95e04c18": { tests: ["src/paginate.findings.test.mjs::paginate > rejects page 0", "src/paginate.findings.test.mjs::paginate > rejects page -1"], epoch: 2 }
```

## Properties

None.

## Manual Criteria

- `paginate-list#EC-1`: follows from AC-2 for an empty list; reviewed at CP-C.

## Extensions

- `f-0c4e7a1b9d23` (epoch 2): Size 0 is accepted instead of throwing RangeError - `src/paginate.findings.test.mjs::paginate > rejects size 0`
- `f-7b2d95e04c18` (epoch 2): Page numbers below 1 return items from the end of the list - `src/paginate.findings.test.mjs::paginate > rejects page 0`, `src/paginate.findings.test.mjs::paginate > rejects page -1`
