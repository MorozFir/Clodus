---
bolt: title-slugs
stage: plan
---

# Plan: title-slugs

## Criteria

- `page-title-slugs#AC-1`: lowercase ASCII words joined by `-`.
- `page-title-slugs#AC-2`: shortening to 60 characters at a word boundary.
- `page-title-slugs#AC-3`: empty slug for titles without letters or digits.

## Approach

`slugify` in `src/text/slug.ts` on top of `stripDiacritics`.
