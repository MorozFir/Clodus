---
bolt: workspace-answers
stage: plan
---

# Plan: workspace-answers

## Criteria

- `answer-from-workspace#AC-1`: retrieve 5 chunks, return the provider answer.
- `answer-from-workspace#AC-2`: source and text of each chunk in the request.

## Approach

`buildRequest` and `answer` in `src/assistant/answer.ts`; the provider and retriever ports already exist.

## Security surface

Chunks come from wiki pages and documents imported by any workspace member.
