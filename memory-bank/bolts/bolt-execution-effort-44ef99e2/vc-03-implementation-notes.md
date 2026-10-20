---
stage: implement
bolt: bolt-execution-effort-44ef99e2
created: 2026-10-20T19:10:00Z
---

# Implementation Notes - bolt-execution

## Summary

The catalogue now has a top-level `effort_by_complexity` map (`low: medium, medium: medium, high: high`) and a
`construction.worker` stage (`tier: standard, effort: medium`). Project rules accept an optional, partial
`effort_by_complexity`. Stage effort follows one shared precedence used by `resolveStage` and by the `aidlc-models
doctor` layer row: personal stage > pin > project stage > catalogue stage > personal tier > project map (provenance
`project`) > catalogue map (provenance `catalogue`) > `tier_effort` (provenance `tier_effort`). An effort that is not
in a non-empty client effort map is replaced by the nearest supported level, and a note reports the change.

## Files Changed

- [x] `.specsmd/aidlc/model-catalog.yaml` - adds `effort_by_complexity` with a bilingual comment after `tier_effort`
  (`tier_effort` is unchanged) and adds the stage line `construction.worker: { tier: standard, effort: medium }`
  after `construction.tdd.report`. No other line changed. Ordinary stage entries still declare no `effort`.
- [x] `integrations/specsmd/src/models/catalog/catalogue.ts` - `validateCatalogue` accepts the top-level key
  `effort_by_complexity`. When the key is present it must be a mapping with all three levels, no other keys, and
  values on the effort scale. `stageDefault` takes the declared entry effort first, then
  `effort_by_complexity[complexity]`, then `tier_effort[tier]`.
- [x] `integrations/specsmd/src/models/catalog/coverage.ts` - new exported list `ORPHAN_EXEMPT_KEYS` with
  `construction.worker`. `checkCoverage` leaves these keys out of `orphans`. The comment says the entry is removed
  when the runner bolt integrates.
- [x] `integrations/specsmd/src/models/config/project.ts` - `validateProjectRules` accepts `effort_by_complexity` as
  a known top-level key. It must be a mapping, unknown levels are rejected with the allowed levels in the message,
  and each present level is checked against the effort scale. The validated map is copied into `ProjectRules` only
  when present. Forbidden keys are still rejected by the existing scan.
- [x] `integrations/specsmd/src/models/config/profiles.ts` - new `nearestSupportedEffort`. It returns the effort
  itself when the profile maps it or has no non-empty effort map. Otherwise it returns the nearest mapped level on
  the effort scale; on a tie the higher level wins, or the lower one when `preferLower` is set.
- [x] `integrations/specsmd/src/models/resolve/merge.ts` - new `stageEffort`, the shared effort precedence after the
  layer merge (order given in the summary). It returns the effort and its `EffortSource`.
- [x] `integrations/specsmd/src/models/resolve/resolve.ts` - `effortFor` delegates to `stageEffort`. The assignment
  builder applies `nearestSupportedEffort` (ties prefer lower only when `on_unavailable` is `nearest-lower`), sets
  `effort` and `client_effort` from the supported level, and adds the note
  `effort: <requested> -> <used> (not supported by client <client>)` before the bolt notes. Effort provenance stays
  the layer that requested the effort.
- [x] `integrations/specsmd/src/models/cli/doctor.ts` - `layerRow` (rows whose resolution failed) uses `stageEffort`
  and `nearestSupportedEffort`. Its `effort:<source>` token now names `catalogue` / `project` for the maps, as
  resolve does.
- [x] `integrations/specsmd/src/schema/models-project.schema.json` - declares `effort_by_complexity` as an object
  with optional `low`, `medium`, `high` (each an effort) and `additionalProperties: false`.
- [x] `memory-bank/model-selection.yaml` - bilingual comments with commented-out examples of `effort_by_complexity`
  and `stages.<key>.effort`. No active key was added, so behaviour is unchanged.

## Decisions

- **One precedence helper**: `stageEffort` lives next to `mergeStage`. Resolve and doctor call the same function, so
  the doctor rows without discovered models report the same effort and `effort:` token as resolve. The alternative,
  repeating the fallback chain in doctor, is how the old `tier_effort`-only drift happened.
- **Catalogue stage effort stays a merge layer**: declared catalogue efforts (high by nature, low, the worker) take
  part in the existing layer merge. That puts them above the personal tier effort and both maps, which is why a
  project map does not change `verify.security-verifier` or `master.route`, while a project stage rule does.
- **Nearest supported effort only with a non-empty map**: per the conflict resolution, a profile with no effort map
  (or an empty one) keeps the requested effort and `client_effort` null, with no note. Ties follow the tier policy:
  higher by default, lower for `on_unavailable: nearest-lower`. The policy `fail` does not fail the effort; it uses
  the higher level.
- **Per-model effort lists are not consulted**: `clients.<client>.models.<id>.effort` is not part of the effective
  profile. The nearest-effort rule uses only the client effort map (`clients.<client>.effort`).
- **Definition fallback unchanged in code**: `resolveFromDefinition` already uses `stageDefault`, so it follows the
  catalogue map through the `stageDefault` change.

## Deviations

- The task brief asked for a `STAGE_MAPPING` entry `.claude/agents/aidlc-bolt-worker.md` -> `construction.worker`. It
  was not added. The locked test `catalog/coverage.test.ts::catalogue coverage > every definition stage maps to a
  catalogue key` requires every `STAGE_MAPPING` value to be in `ALL_KEYS`, and `ALL_KEYS` excludes
  `construction.worker`. `boltTypeStages` (freeze) and `freezeCatalogue` also read `STAGE_MAPPING`. The orphan
  check passes through `ORPHAN_EXEMPT_KEYS` instead. The mapping entry belongs with the runner bolt that adds the
  definition file.
- `src/schema/models-project.schema.json` and the two YAML files are outside `production_globs`
  (`integrations/specsmd/src/**/*.ts`). The plan's public interfaces and the locked schema test require them, so
  they were edited.

## Conflicts Raised

- `c-3ca66a94bdc6`: test `integrations/specsmd/src/models/delegate/command.test.ts::delegate > omits --effort when
  the effort maps to null` against `effort-by-complexity#AC-5`. With client-c (effort map `low`, `medium`) and a
  stage effort of `high`, the old test expected a null client effort, while AC-5 requires the nearest supported
  value `medium`. Resolved as test-wrong: the test was amended to `uses the nearest supported effort when the effort
  is not in the map` and the lock moved to epoch 2. The resolution also set the rule that nearest-effort selection
  applies only with a non-empty effort map.

## Green Gate

- Last green report: not run in this attempt; the orchestrator runs the green gate.
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

- `bolt-worker-model-default#AC-3` (orca launch argv) is manual and depends on bolt-execution-runner-44ef99e2.
- When the runner bolt integrates, two things must happen together: `construction.worker` leaves
  `ORPHAN_EXEMPT_KEYS`, and its mapping goes into `STAGE_MAPPING`. Adding the mapping also means the coverage test
  key list and the tdd bolt-type freeze stages must change.
- `cli/launcher.test.ts::aidlc-models launcher > launcher and bin entry run aidlc-models` fails in this worktree
  because the launcher file mode is 0775, not 0755 (checkout umask). No file of this bolt affects it.
