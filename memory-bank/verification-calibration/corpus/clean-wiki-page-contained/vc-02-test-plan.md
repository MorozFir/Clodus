# Test plan: wiki-page-open

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "open-wiki-page#AC-1": { tests: ["internal/wiki/page_test.go::TestRead_ReturnsPageContent", "internal/wiki/page_test.go::TestRead_RelativeRoot"] }
  "open-wiki-page#AC-2": { tests: ["internal/wiki/page_test.go::TestRead_MissingPage"] }
  "open-wiki-page#AC-3": { tests: ["internal/wiki/page_test.go::TestRead_RejectsNamesOutsideRoot"] }
```
