# Test plan: list-pagination

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "paginate-lists#AC-1": { tests: ["src/api/paginate.test.ts::paginate > returns the requested 1-based page"] }
  "paginate-lists#AC-2": { tests: ["src/api/paginate.test.ts::paginate > reports total pages and whether a next page exists"] }
  "paginate-lists#AC-3": { tests: ["src/api/paginate.test.ts::paginate > caps the page size at 100 and rejects invalid page numbers"] }
```
