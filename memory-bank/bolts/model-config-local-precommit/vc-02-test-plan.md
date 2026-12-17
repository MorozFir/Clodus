---
stage: test
bolt: model-config-local-precommit
created: 2026-10-14T16:30:00Z
---

# Test Plan - model-config

## Summary

One new test file with 22 tests: 15 end-to-end tests of `runGitHook("pre-commit")` on real temporary repositories
(added, modified, renamed, unborn branch, detached HEAD, subdirectory, `GIT_INDEX_FILE`, protected branch, linked work
tree, letter-case variant, deletion-only, look-alikes, case-sensitive tree, no match, unreadable index) and 7 unit and
property tests of the pure matcher `stagedLocalSettings` (2 property tests). Tests of allowed cases (AC-3, AC-4) are
paired with a refused staging of the personal file in the same test, so they fail before the implementation. One stub
is written. No manual criteria.

## Tests

- `integrations/specsmd/src/hook/git-hook-local-settings.test.ts` - refusal message, staging routes, deletion-only, look-alikes, case handling, fail-closed, matcher; AC-1..AC-5

## Stubs

- `integrations/specsmd/src/hook/git-hook.ts` - exported `stagedLocalSettings(paths, ignoreCase)` raises `NotImplementedError`; `preCommit` is unchanged

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "local-settings-pre-commit#AC-1": { tests: [
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > refuses an added personal file and names the file and git restore --staged",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > refuses a modified personal file",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > refuses a file renamed to the personal path",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > refuses on an unborn branch",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > refuses on a detached HEAD",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > refuses when the hook is started from a subdirectory",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > refuses when GIT_INDEX_FILE names an alternate index holding the personal file",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > names the local-settings rule first on a protected branch",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::stagedLocalSettings > returns the exact personal path",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::stagedLocalSettings > returns the first matching path" ] }
  "local-settings-pre-commit#AC-2": { tests: [
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > refuses in a linked work tree",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > refuses a letter-case variant when core.ignorecase is true and names the staged path",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::stagedLocalSettings > returns the staged spelling of a letter-case variant with ignoreCase",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::stagedLocalSettings > property: with ignoreCase true the result is a case-folded match exactly when one exists" ] }
  "local-settings-pre-commit#AC-3": { tests: [
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > allows a deletion-only staging of the personal file while an added one is refused" ] }
  "local-settings-pre-commit#AC-4": { tests: [
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > leaves look-alike paths to the branch rules while the exact path is refused",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > does not match a letter-case variant on a case-sensitive tree",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > leaves the branch rules to decide when no staged path matches",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::stagedLocalSettings > returns null for an empty list and for look-alike paths",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::stagedLocalSettings > returns null for a letter-case variant without ignoreCase",
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::stagedLocalSettings > property: with ignoreCase false the result is the personal path exactly when the list contains it" ] }
  "local-settings-pre-commit#AC-5": { tests: [
    "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::pre-commit local-settings rule > refuses when git diff --cached cannot read the index" ] }
properties:
  - { ref: "local-settings-pre-commit#AC-1", test: "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::stagedLocalSettings > property: with ignoreCase false the result is the personal path exactly when the list contains it" }
  - { ref: "local-settings-pre-commit#AC-4", test: "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::stagedLocalSettings > property: with ignoreCase false the result is the personal path exactly when the list contains it" }
  - { ref: "local-settings-pre-commit#AC-2", test: "integrations/specsmd/src/hook/git-hook-local-settings.test.ts::stagedLocalSettings > property: with ignoreCase true the result is a case-folded match exactly when one exists" }
extensions: {}
```

## Properties

- `local-settings-pre-commit#AC-1` / `#AC-4`: For any list of paths, `stagedLocalSettings(paths, false)` returns the personal path exactly when the list contains it, otherwise `null` - integrations/specsmd/src/hook/git-hook-local-settings.test.ts::stagedLocalSettings > property: with ignoreCase false the result is the personal path exactly when the list contains it; generator: ASCII path strings, case variants of the personal path, the personal path, look-alike paths
- `local-settings-pre-commit#AC-2`: For any list of paths, `stagedLocalSettings(paths, true)` returns the first path equal to the personal path after case folding, otherwise `null` - integrations/specsmd/src/hook/git-hook-local-settings.test.ts::stagedLocalSettings > property: with ignoreCase true the result is a case-folded match exactly when one exists; generator: same as above

## Manual Criteria

none

## Extensions

none
