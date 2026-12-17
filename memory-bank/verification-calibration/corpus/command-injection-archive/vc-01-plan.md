---
bolt: space-archive-export
stage: plan
---

# Plan: space-archive-export

## Criteria

- `export-space-archive#AC-1`: archive of the space directory at `<OutDir>/<space>.tar.gz`.
- `export-space-archive#AC-2`: unknown space -> `ErrUnknownSpace`, no file written.

## Approach

`Exporter.Archive` in `internal/export/archive.go` checks the space directory and runs `tar` with the context of the
request.

## Security surface

`space` is taken from the request path of `POST /spaces/{space}/export`.
