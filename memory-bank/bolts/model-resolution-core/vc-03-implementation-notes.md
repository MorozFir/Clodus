---
stage: implement
bolt: model-resolution-core
created: 2026-10-14T20:40:00Z
---

# Implementation Notes - model-resolution

## Summary

The complexity rubric and the resolution pipeline were implemented in the nine stub files. A stage is resolved by a
layer merge, tier clamping, an explicit-model check and an availability walk; the frozen per-bolt assignment is
written and read back. All 55 locked tests of the bolt pass, together with the 38 tests of `src/models/catalog`.

## Files Changed

- [x] `integrations/specsmd/src/models/complexity/rubric.ts` - rubric table (score up to 6 low, up to 9 medium, above high; one distinct risk flag raises one step, two or more give high), validation of the four scores and the risk list into one `ModelConfigError` for `bolt.md`, generated rationale, defaulted assessment for a missing block.
- [x] `integrations/specsmd/src/models/resolve/errors.ts` - the sentinel `NotImplementedError` and `notImplemented` were removed (no remaining user); `ResolutionError` is unchanged.
- [x] `integrations/specsmd/src/models/resolve/bolt.ts` - reads `models.complexity` (level and source) and validates `models.pin` (tier or model required, unknown keys, tier, effort, model id, stage list against `knownStages`).
- [x] `integrations/specsmd/src/models/resolve/merge.ts` - per-field last-layer-wins merge over catalogue, project, pin and personal with the provenance layer; a layer's own tier beats its `by_complexity`; a pin with `stages` applies only to the listed stages.
- [x] `integrations/specsmd/src/models/resolve/constraints.ts` - stage bounds (inverted bounds are a `ModelConfigError`), tier clamping with notes, explicit-model check against the four lists, candidate filtering.
- [x] `integrations/specsmd/src/models/resolve/availability.ts` - `tierCandidates` (empty for missing, unsupported and model-less tiers, finding `f-5f3b72e843b4`), the policy walk and `ResolutionError` with sorted excluded ids.
- [x] `integrations/specsmd/src/models/resolve/resolve.ts` - client choice, effective profile, frozen entry shortcut, explicit model path, definition fallback for missing discovery, availability walk, effort derivation, key-sorted serialization.
- [x] `integrations/specsmd/src/models/resolve/freeze.ts` - stage set per bolt type from `STAGE_MAPPING`, all-or-nothing freeze with `writeAtomic`, read-back with validation of schema, tier, effort and model id.
- [x] `integrations/specsmd/src/models/resolve/types.ts` - unchanged (types were final in the stub).

## Decisions

- **Explicit model skips the walk**: a model set by project, pin or personal that passes the four lists is returned directly with the tier after clamping; the tier candidates are not consulted, so it works without discovery (D7) and cannot fail on exhausted candidates.
- **Stage set from the mapping table**: `boltTypeStages` selects `STAGE_MAPPING` entries whose source id names the bolt type file, and for the tdd-verified type adds every mapped `verify.*` key; no stage key is repeated in the new code.
- **Definition fallback honours lists**: the definition model is used only if it passes the forbidden, allowed and availability lists; otherwise the discovery error is thrown.
- **Freeze failure message**: lists the message of every failed stage (each names its stage); `ResolutionError.stages` holds the sorted stage keys. Only `ResolutionError` is collected; configuration errors propagate at once.
- **Existing-file check before resolution**: a frozen bolt without `force` fails with exit 5 before any stage is resolved.
- **Error file names**: rubric and pin errors use `bolt.md`; missing client and "no tier for a stage" use `model-catalog.yaml`; inverted bounds use `models.yaml`.

## Deviations

None from the plan. The removal of the sentinel from `errors.ts` is a cleanup of the stub scaffolding.

## Conflicts Raised

None.

## Green Gate

- Last green report: `verification/gates/green-0-1.json` (exit 0, reviewed tree `b1e4ebb5f7eeb6b9b36f3d89af5a557a7122dc4d`)
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

- `models` in a `bolt.md` frontmatter that is not a mapping is treated as absent (defaulted level, no pin).
- Frozen read-back validates schema, stage mapping, tier, effort and model id only; other entry fields are trusted from the file.
- Coverage of the new files: 95.9% lines, 93.6% branches.
