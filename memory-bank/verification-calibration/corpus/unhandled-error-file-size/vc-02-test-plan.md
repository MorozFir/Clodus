# Test plan: index-byte-budget

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "indexing-budget#AC-1": { tests: ["internal/index/budget_test.go::TestTotalSize_SumsFiles"] }
  "indexing-budget#AC-2": { tests: ["internal/index/budget_test.go::TestCheckBudget_Limit"] }
```
