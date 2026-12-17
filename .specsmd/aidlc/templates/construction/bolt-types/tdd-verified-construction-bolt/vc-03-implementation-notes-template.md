---
stage: implement
bolt: {bolt-id}
created: {YYYY-MM-DDTHH:MM:SSZ}
---

# Implementation Notes - {unit-name}

Describe what changed and why, without code: no snippets, signatures or line-by-line explanations. The functional
verifier compares these notes with the diff after its own tracing, so state facts that can be checked.

## Summary

{Two or three sentences on what was built and how the locked tests are satisfied}

## Files Changed

- [x] `{path/to/file}` - {what the file is responsible for after the change}
- [x] `{path/to/file}` - {what the file is responsible for after the change}

## Decisions

- **{Decision}**: {why this approach was chosen; alternatives considered}

## Deviations

{Differences from `vc-01-plan.md` and the reason for each, or "None"}

## Conflicts Raised

{Conflicts reported with the conflict command (test id, criterion, reason, resolution), or "None"}

## Green Gate

- Last green report: `verification/gates/green-{round}-{attempt}.json`
- Attempts in this round: {n}

## Dependencies Added

- [x] `{package}` - {why it is needed}

## Developer Notes

{Gotchas or context for future work; keep it brief}
