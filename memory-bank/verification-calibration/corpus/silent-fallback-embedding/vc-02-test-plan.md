# Test plan: chunk-embedding

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "index-chunks#AC-1": { tests: ["src/index/embed.test.ts::indexChunks > embeds in batches of 16 and writes every chunk with its own vector"] }
  "index-chunks#AC-2": { tests: ["src/index/embed.test.ts::indexChunks > writes nothing for an empty list"] }
```
