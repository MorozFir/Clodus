---
stage: test
bolt: tool-guards-config-protection-6d7e2dab
created: 2026-12-11T11:40:00Z
---

# Test Plan - tool-guards

## Summary

Three test files, 21 tests, one of them a property test. Hook behaviour is exercised through `preToolUse`, delivery
behaviour through `aidlc-git` on temporary repositories, the condensed MR/PR body through `composeMergeRequest`.
No new stubs were written; `hook/path-rules-config.ts` was already present and raises `NotImplementedError`.

## Tests

- `integrations/specsmd/src/hook/path-rules-config.test.ts` - classification and coverage; denial of native, Bash
  redirect and `tee` writes of marked runs; owned and unmarked writes pass (AC-1, AC-2)
- `integrations/specsmd/src/git/finish/config-integrate.test.ts` - refusal of add, modify and delete; widening on the
  bolt branch does not count; merge once the change is owned (AC-3, AC-2)
- `integrations/specsmd/src/git/finish/config-finish.test.ts` - section in the MR/PR description, kept when condensed,
  absent without changes (AC-4)

## Stubs

- `integrations/specsmd/src/hook/path-rules-config.ts` - `isCheckConfigPath`, `uncoveredCheckConfigs`; raises the
  sentinel error

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "check-config-protected#AC-1":
    tests:
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::check configuration paths > AC-1 recognises linter and type-check configuration at any depth"
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::check configuration paths > AC-1 leaves other files, including vitest configuration, unclassified"
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::hook: check configuration writes of marked runs > AC-1 denies Write of .golangci.yml outside owned_paths"
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::hook: check configuration writes of marked runs > AC-1 denies Edit of web/eslint.config.mjs outside owned_paths"
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::hook: check configuration writes of marked runs > AC-1 denies MultiEdit of tsconfig.build.json outside owned_paths"
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::hook: check configuration writes of marked runs > AC-1 denies the Bash write `echo '{}' > tsconfig.json`"
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::hook: check configuration writes of marked runs > AC-1 denies the Bash write `echo x >> .golangci.yml`"
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::hook: check configuration writes of marked runs > AC-1 denies the Bash write `echo '{}' | tee web/.eslintrc.json`"
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::hook: check configuration writes of marked runs > AC-1 denies the write of a role subagent"
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::hook: check configuration writes of marked runs > AC-1 denies the write when no bolt can be determined"
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::hook: check configuration writes of marked runs > AC-1 AC-2 property: a marked write is denied exactly when it is check configuration that no owned entry covers"
  "check-config-protected#AC-2":
    tests:
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::check configuration paths > AC-2 an owned entry covers a path by glob, by file name or by directory, and the rest keeps its order"
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::hook: check configuration writes of marked runs > AC-2 passes native and Bash writes of an owned file and denies an unowned one"
      - "integrations/specsmd/src/hook/path-rules-config.test.ts::hook: check configuration writes of marked runs > AC-2 leaves the session without a worker marker unaffected"
      - "integrations/specsmd/src/git/finish/config-integrate.test.ts::integrate and check configuration > AC-2 AC-3 refuses only the uncovered file and merges once the rest is owned"
  "check-config-protected#AC-3":
    tests:
      - "integrations/specsmd/src/git/finish/config-integrate.test.ts::integrate and check configuration > AC-3 refuses a bolt branch that adds web/tsconfig.json outside owned_paths"
      - "integrations/specsmd/src/git/finish/config-integrate.test.ts::integrate and check configuration > AC-3 refuses a bolt branch that modifies .golangci.yml outside owned_paths"
      - "integrations/specsmd/src/git/finish/config-integrate.test.ts::integrate and check configuration > AC-3 refuses a bolt branch that deletes eslint.config.js outside owned_paths"
      - "integrations/specsmd/src/git/finish/config-integrate.test.ts::integrate and check configuration > AC-3 does not accept owned_paths widened on the bolt branch"
      - "integrations/specsmd/src/git/finish/config-integrate.test.ts::integrate and check configuration > AC-2 AC-3 refuses only the uncovered file and merges once the rest is owned"
  "check-config-protected#AC-4":
    tests:
      - "integrations/specsmd/src/git/finish/config-finish.test.ts::check configuration changes in the MR/PR description > AC-4 intent finish lists added, modified and deleted check configuration"
      - "integrations/specsmd/src/git/finish/config-finish.test.ts::check configuration changes in the MR/PR description > AC-4 the section is kept in a condensed body and absent without such changes"
properties:
  - { ref: "check-config-protected#AC-1", test: "integrations/specsmd/src/hook/path-rules-config.test.ts::hook: check configuration writes of marked runs > AC-1 AC-2 property: a marked write is denied exactly when it is check configuration that no owned entry covers" }
extensions: {}
```

## Properties

- `check-config-protected#AC-1`: a marked write is denied exactly when the path is check configuration and no owned
  entry covers it - `integrations/specsmd/src/hook/path-rules-config.test.ts`; generator: directories inside and outside
  the owned entries combined with check configuration and other basenames (exhaustive cartesian product)

## Manual Criteria

none

## Extensions

none
