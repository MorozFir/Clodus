---
bolt: chunk-embedding
stage: plan
---

# Plan: chunk-embedding

## Criteria

- `index-chunks#AC-1`: batches of 16, one vector per chunk, in order.
- `index-chunks#AC-2`: no calls for an empty input.

## Approach

`embedBatch` and `indexChunks` in `src/index/embed.ts` over the existing `Embedder` and `VectorStore` ports.
