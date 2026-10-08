# Test plan: page-render-cache

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "rendered-page-cache#AC-1": { tests: ["internal/render/cache_test.go::TestCache_RendersOnceAndReuses"] }
  "rendered-page-cache#AC-2": { tests: ["internal/render/cache_test.go::TestCache_InvalidateReloads"] }
  "rendered-page-cache#AC-3": { tests: ["internal/render/cache_test.go::TestCache_LoadErrorIsReturnedAndNotCached"] }
```
