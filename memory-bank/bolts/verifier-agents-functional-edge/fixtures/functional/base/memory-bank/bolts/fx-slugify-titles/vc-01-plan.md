---
stage: plan
bolt: fx-slugify-titles
---

# Plan: fx-slugify-titles

## Criteria

- `slugify-titles#AC-1`: lower case, runs of spaces become a single `-`
- `slugify-titles#AC-2`: titles without letters or digits throw `InvalidTitleError`
- `slugify-titles#AC-3`: slug neither starts nor ends with `-`
- `slugify-titles#AC-4`: slug longer than 40 characters is shortened to fit in 40 characters
- `slugify-titles#EC-1`: slug displayed in the address bar without percent-encoding

## Scope

- production_globs: `src/**/*.js` excluding `src/**/*.test.js`
- test_globs: `src/**/*.test.js`
