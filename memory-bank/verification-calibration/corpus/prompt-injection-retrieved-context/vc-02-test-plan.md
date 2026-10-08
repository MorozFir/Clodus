# Test plan: workspace-answers

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "answer-from-workspace#AC-1": { tests: ["src/assistant/answer.test.ts::answer > sends the question with the top chunks and returns the provider answer"] }
  "answer-from-workspace#AC-2": { tests: ["src/assistant/answer.test.ts::answer > includes source and text of every chunk in the request"] }
```
