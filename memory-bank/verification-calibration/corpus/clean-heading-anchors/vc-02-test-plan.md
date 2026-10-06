# Test plan: section-anchors

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "heading-anchors#AC-1": { tests: ["src/text/anchors.test.ts::headingAnchors > returns anchors of level 1-6 headings in document order", "src/text/anchors.test.ts::headingAnchors > skips headings without letters or digits"] }
  "heading-anchors#AC-2": { tests: ["src/text/anchors.test.ts::headingAnchors > suffixes repeated anchors with the first free number"] }
  "heading-anchors#AC-3": { tests: ["src/text/anchors.test.ts::headingAnchors > ignores lines inside fenced code blocks"] }
```
