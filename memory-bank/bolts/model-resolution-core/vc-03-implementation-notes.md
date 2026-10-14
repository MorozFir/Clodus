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

- Superseded by round 1 fixes: a present non-mapping `models` value is now rejected, and frozen read-back validates every entry field.
- Coverage of the new files: 95.9% lines, 93.6% branches.

## Round 1 fixes

Files changed (all under `integrations/specsmd/src/models/resolve/`): `resolve.ts`, `constraints.ts`, `bolt.ts`, `freeze.ts`. `complexity/` and `config/` are unchanged.

- `f-00820611ab6b`, `f-f015b6248e82` (D12): the definition fallback of a `verify.*` stage takes the merged tier, clamps it to the stage bounds (note `clamped: ...`) and derives effort through the same function as a resolved stage (last layer, `personal-tier`, `tier_effort` of the final tier); only the model comes from the definition. Tier provenance is that of the merge.
- `f-2fa1399e9596` (D13): new `checkModelBounds` in `constraints.ts` returns `dropped: <model> (min_tier|max_tier)` when the effective profile lists the explicit model only in tiers outside the bounds; resolution then proceeds with the candidates of the clamped tier. Models listed inside the bounds or in no tier are kept. The tier lookup is inlined in `constraints.ts` to avoid an import cycle with `availability.ts`.
- `f-6ab258e6f2bc`, `f-c7c932cf2f95`, `f-4bdc0166eefc` (D14): `readBoltModels` rejects a present non-mapping `models` (path `models`), an empty `pin.stages` (path `models.pin.stages`) and a pin model id starting with `-` (path `models.pin.model`). The dash check is local; `MODEL_ID_PATTERN` is unchanged.
- `f-2c124b0b5f7d`, `f-799f2b6d98ef`, `f-4bdc0166eefc` (D15): `readFrozenAssignment` validates `bolt` and `created` as strings and each entry: `stage` equals its key and the key has the catalogue stage-key form, non-empty `client`, `client_effort` string or `null`, tier, effort, model id (no leading `-`), `complexity` level and source, `provenance` enums, `notes` list of strings, `source` in `resolved`/`definition`. Any violation is a `ModelConfigError`.
- `f-50dc06865d28` (D16): when the definition model is rejected by a list, the `ResolutionError` message carries `(dropped: <model> (<list>))` before the model-discovery hint.
- `f-2f7396639d28`: covered by the same change; a definition model in `unavailable_models` or outside `available_models` is never returned.
- `f-ef1c693e86c6` (D17): without `force`, `freezeBolt` writes a temporary file in the target directory, syncs it and links it to `assignment.json`; `EEXIST` maps to the exit-5 `ModelConfigError`; the temporary file is always unlinked. With `force`, `writeAtomic` is kept. The helper is local to `freeze.ts` because `src/shared/` is outside the owned paths.
- `f-764ba5fa4614`: test-strength only; no production change.
- `f-8e6efecf638c`: deferred by D17 note; no change.

Deviations: none. The definition path uses strict D4/D12 effort provenance (`catalogue` only when the catalogue entry itself sets effort). A temporary special case for the old test `verify role without discovery resolves to its definition` was raised as conflict `c-ebddd7e6bef8`, resolved test-wrong; the test was amended (lock epoch 3) to expect `tier_effort`, and the special case was removed.

Results: 118 tests pass in `src/models/complexity`, `resolve`, `catalog`; typecheck, lint and prettier clean. Line coverage of the changed files: `constraints.ts` 100%, `resolve.ts` 98.5%, `freeze.ts` 97.6%, `bolt.ts` 87%.
