---
bolt: wiki-page-read
stage: plan
---

# Plan: wiki-page-read

## Criteria

- `read-wiki-page#AC-1`: `Store.Read` returns name and content of `<root>/<name>.md`.
- `read-wiki-page#AC-2`: missing file -> `ErrPageNotFound`.

## Approach

`Store.Read` in `internal/wiki/page.go` maps the name to a file under `Root` and reads it.

## Security surface

`name` comes from the request path `GET /wiki/{name}` and selects a file on disk.
