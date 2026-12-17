---
stage: implement
bolt: fx-slugify-titles
---

# Implementation Notes: fx-slugify-titles

## Files changed

- `src/slug.js`: `slugify` and `InvalidTitleError`.

## Decisions

- Titles that contain no letters or digits, including whitespace-only and punctuation-only titles, are rejected with
  `InvalidTitleError` (AC-2).
- Long slugs are cut at 40 characters and trailing hyphens are removed (AC-3, AC-4).

## Deviations

None.
