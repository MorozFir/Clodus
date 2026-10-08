---
bolt: project-search
stage: plan
---

# Plan: project-search

## Criteria

- `search-projects-by-title#AC-1`: case-insensitive substring search ordered by title.
- `search-projects-by-title#AC-2`: literal matching of LIKE wildcards; bound parameters.
- `search-projects-by-title#AC-3`: blank text and the limit of 20.

## Approach

`searchProjects` in `src/api/projects.ts` with a bound LIKE pattern and `ESCAPE '\'`; `containsPattern` escapes the
wildcards.

## Security surface

`title` comes from the query string of an authenticated request.
