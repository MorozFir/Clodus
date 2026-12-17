---
bolt: wiki-page-open
stage: plan
---

# Plan: wiki-page-open

## Criteria

- `open-wiki-page#AC-1`: name and content of `<root>/<name>.md`, names with `/` segments.
- `open-wiki-page#AC-2`: missing file -> `ErrPageNotFound`.
- `open-wiki-page#AC-3`: name allowlist and resolved-path containment -> `ErrInvalidName`.

## Approach

`Store.Read` validates the name against an allowlist pattern, resolves root and page with `filepath.EvalSymlinks`, and
reads the file only when the resolved path stays under the resolved root.

## Security surface

`name` comes from the request path `GET /wiki/{name}`.
