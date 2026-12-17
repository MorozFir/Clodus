# Test plan: wiki-page-read

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "read-wiki-page#AC-1": { tests: ["internal/wiki/page_test.go::TestRead_ReturnsPageContent"] }
  "read-wiki-page#AC-2": { tests: ["internal/wiki/page_test.go::TestRead_MissingPage"] }
```
