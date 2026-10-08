# Test plan: fetch-retry

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "retry-fetches#AC-1": { tests: ["internal/fetch/retry_test.go::TestDo_RetriesWithDoublingCappedDelays", "internal/fetch/retry_test.go::TestDo_ReturnsTheLastErrorWrapped", "internal/fetch/retry_test.go::TestDo_LargeMaxDelaysNeverOverflow"] }
  "retry-fetches#AC-2": { tests: ["internal/fetch/retry_test.go::TestDo_StopsWhenContextIsCancelled", "internal/fetch/retry_test.go::TestSleepContext_ReturnsOnCancel"] }
  "retry-fetches#AC-3": { tests: ["internal/fetch/retry_test.go::TestDo_RejectsInvalidPolicy"] }
```
