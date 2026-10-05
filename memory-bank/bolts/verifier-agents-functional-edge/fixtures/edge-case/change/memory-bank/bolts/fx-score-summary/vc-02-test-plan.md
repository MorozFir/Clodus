---
stage: test
bolt: fx-score-summary
---

# Test Plan: fx-score-summary

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "score-summary#AC-1": { tests: ["src/score.test.js::summarize > returns count, rounded mean and top player (AC-1)"] }
  "score-summary#AC-2": { tests: ["src/score.test.js::formatSummary > formats count, mean and top player (AC-2)"] }
  "score-summary#EC-1": { tests: ["src/score.test.js::summarize > returns count, rounded mean and top player (AC-1)"] }
  "score-summary#EC-2": { tests: ["src/score.test.js::summarize > first listed player wins a tie (EC-2)"] }
properties: []
extensions: {}
```
