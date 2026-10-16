---
stage: implement
bolt: model-config-local-precommit
created: 2026-10-14T00:00:00Z
---

# Implementation Notes - model-config

## Summary

The `pre-commit` hook gained a `local-settings` rule that refuses a commit whose index holds the personal model
settings file. The stub matcher was replaced with a real one, and the check runs before the HEAD and branch logic,
so it applies on protected branches, unborn branches, detached HEAD, subdirectories and linked work trees.

## Files Changed

- [x] `integrations/specsmd/src/hook/git-hook.ts` - rule id `local-settings`; matcher `stagedLocalSettings`; reading of staged paths and of `core.ignorecase`; refusal in `preCommit`; header comment updated; the `NotImplementedError` class removed.

## Decisions

- **Staged paths source**: `git diff --cached --name-only -z --diff-filter=d` through the existing git runner, so the hook environment (including `GIT_INDEX_FILE`) is passed through; NUL-separated output avoids path quoting; deletions are excluded so a deletion-only staging passes.
- **Fail-closed**: a non-zero status of the diff command refuses the commit with a `[local-settings]` line.
- **Case folding**: when `core.ignorecase` reads as true (`--type=bool`), both sides are lowercased; the staged spelling is returned and printed.
- **Path echo**: plain paths are printed as they are (so `git restore --staged <path>` is usable); paths with control characters are printed JSON-escaped on one line.
- **Constant reuse**: the path comes from `LOCAL_SETTINGS_PATH` in `local-settings-rule.ts`, not duplicated.

## Deviations

None

## Conflicts Raised

None

## Green Gate

- Last green report: not yet produced (run by the orchestrator)
- Attempts in this round: 1

## Dependencies Added

None

## Developer Notes

Local run from `integrations/specsmd`: build, typecheck and lint clean; `vitest run src/hook/` 42 files, 1136 tests passed.
