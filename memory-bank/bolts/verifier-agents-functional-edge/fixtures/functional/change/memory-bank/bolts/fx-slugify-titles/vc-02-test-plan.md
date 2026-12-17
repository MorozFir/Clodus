---
stage: test
bolt: fx-slugify-titles
---

# Test Plan: fx-slugify-titles

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "slugify-titles#AC-1": { tests: ["src/slug.test.js::slugify > lower-cases and joins words with a single hyphen (AC-1)"] }
  "slugify-titles#AC-2": { tests: ["src/slug.test.js::slugify > rejects a title without letters or digits (AC-2)"] }
  "slugify-titles#AC-3": { tests: ["src/slug.test.js::slugify > never starts or ends with a hyphen (AC-3)"] }
  "slugify-titles#AC-4": { tests: ["src/slug.test.js::slugify > shortens long slugs to 40 characters (AC-4)"] }
  "slugify-titles#EC-1": { manual: "needs the address bar of each supported browser; checked by the editor at CP-C" }
properties: []
extensions: {}
```
