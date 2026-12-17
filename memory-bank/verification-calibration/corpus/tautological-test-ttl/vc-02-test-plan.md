# Test plan: render-cache-ttl

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "cache-ttl#AC-1": { tests: ["src/cache/ttl.test.ts::ttl > returns the value of an entry younger than the ttl"] }
  "cache-ttl#AC-2": { tests: ["src/cache/ttl.test.ts::ttl > treats an entry exactly ttl old as expired"] }
  "cache-ttl#AC-3": { tests: ["src/cache/ttl.test.ts::ttl > uses a custom ttl when given"] }
```
