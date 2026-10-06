# Test plan: title-slugs

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "page-title-slugs#AC-1": { tests: ["src/text/slug.test.ts::slugify > lowercases, strips diacritics and joins words with hyphens"] }
  "page-title-slugs#AC-2": { tests: ["src/text/slug.test.ts::slugify > shortens long titles to at most 60 characters at a word boundary"] }
  "page-title-slugs#AC-3": { tests: ["src/text/slug.test.ts::slugify > returns an empty slug for a title without letters or digits"] }
```
