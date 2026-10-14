---
stage: test
bolt: model-resolution-core
created: 2026-10-14T18:00:00Z
---

# Test Plan - model-resolution

## Summary

55 tests in 6 new test files (`rubric.test.ts`, `merge.test.ts`, `resolve.test.ts`, `constraints.test.ts`, `availability.test.ts`, `freeze.test.ts`); 4 of them are property tests (fast-check); no manual criteria.
Tests are written from the criteria and decisions D1-D11 of `vc-01-plan.md` and design sections 4 and 5. Most tests build layers in code with placeholder ids (`model-a`..`model-e`, `client-a`); the definition
fallback reads `testdata/models/resolve/agents/aidlc-implementer.md`; freeze tests write to temporary directories (`os.tmpdir`) and use a placeholder catalogue that has every stage key mapped in `STAGE_MAPPING` plus the six `verify.*` roles at tier `standard`.
Contract choices fixed by the stubs: `NotImplementedError` and `notImplemented` live in `resolve/errors.ts` (sentinel); `ResolutionError(message, { stage, tier, unavailable, stages })` is implemented as data (exit 3, code `model-resolution`);
`mergeStage`, `selectModel`, `resolveStage`, `serializeAssignment`, `readFrozenAssignment` are synchronous and `freezeBolt` is asynchronous; `readBoltModels(frontmatter, { knownStages? })`; `clampTier` and `checkExplicitModel` return notes
`clamped: <from> -> <to> (min_tier|max_tier)` and `dropped: <model> (<list name>)` with list names `forbidden_models`, `allowed_models`, `unavailable_models`, `available_models`; `TierBounds = { min, max }`; rubric rationale per D1
(`score 5 (1+1+1+2), risk security -> low+1`); the ids of `ResolutionError.unavailable` are sorted, the message contains `tier <tier>` and `unavailable: <ids or none>`; the error file name of rubric and bolt validation is `bolt.md`, of the frozen
file the path ending in `assignment.json`. Beyond the planned names, extra tests cover `readBoltModels`, client choice (D6), frozen read-back validation, effort following the final tier (D4), explicit model without discovery (D7), and default policy; they are linked to the nearest criterion.
All tests fail against the stubs with the sentinel or with an assertion on it.

## Tests

- `integrations/specsmd/src/models/complexity/rubric.test.ts` - 81 x 8 table, property, defaulted block, invalid scores, calibration bolts, risk flags (complexity-rubric#AC-1..AC-4, EC-1, EC-2)
- `integrations/specsmd/src/models/resolve/merge.test.ts` - pairwise layer precedence with provenance, by_complexity, personal unknown stage key, pin `stages`, `readBoltModels` (layered-precedence-merge#AC-1, AC-2, EC-1, EC-2)
- `integrations/specsmd/src/models/resolve/resolve.test.ts` - `resolveStage` output, effort fallback, definition fallback and discovery refusal, frozen entry, byte-stable serialization (layered-precedence-merge#AC-1, AC-3..AC-5)
- `integrations/specsmd/src/models/resolve/constraints.test.ts` - clamping with notes, forbidden or disallowed explicit models, allowed list, forced tier, all-forbidden fallback (constraint-clamping#AC-1..AC-3, EC-1, EC-2)
- `integrations/specsmd/src/models/resolve/availability.test.ts` - nearest-higher, nearest-lower, fail, error content, availability property, unsupported tier (D9), empty `available_models` (unavailable-model-fallback#AC-1..AC-4, EC-1, EC-2)
- `integrations/specsmd/src/models/resolve/freeze.test.ts` - stage sets of the four bolt types, frozen file, source `frozen`, read-back validation, exit 5 without force, atomic failure (bolt-assignment-freeze#AC-1..AC-3, EC-1)
- `integrations/specsmd/src/models/resolve/test-helpers.ts` - layer builders, placeholder catalogue, error probes
- Fixtures: `integrations/specsmd/testdata/models/resolve/**` (role definition `agents/aidlc-implementer.md`, `personal-valid.yaml`, `personal-unknown-stage.yaml`)

## Stubs

- `integrations/specsmd/src/models/complexity/rubric.ts` - `RISK_FLAGS`, types, `rubricLevel`, `assessComplexity` raise the sentinel
- `integrations/specsmd/src/models/resolve/types.ts` - types only
- `integrations/specsmd/src/models/resolve/errors.ts` - `NotImplementedError`, `notImplemented`, `ResolutionError` (final)
- `integrations/specsmd/src/models/resolve/bolt.ts` - `readBoltModels` raises the sentinel
- `integrations/specsmd/src/models/resolve/merge.ts` - `MergeInput`, `MergeResult`, `mergeStage` raises the sentinel
- `integrations/specsmd/src/models/resolve/constraints.ts` - `TierBounds`, `stageBounds`, `clampTier`, `checkExplicitModel`, `filterCandidates` raise the sentinel
- `integrations/specsmd/src/models/resolve/availability.ts` - `SelectInput`, `tierCandidates`, `selectModel` raise the sentinel
- `integrations/specsmd/src/models/resolve/resolve.ts` - `resolveStage`, `serializeAssignment` raise the sentinel
- `integrations/specsmd/src/models/resolve/freeze.ts` - `ASSIGNMENT_SCHEMA`, `ASSIGNMENT_FILE` (final), `boltTypeStages`, `freezeBolt`, `readFrozenAssignment` raise the sentinel

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "complexity-rubric#AC-1": { tests: ["integrations/specsmd/src/models/complexity/rubric.test.ts::complexity rubric > rubric level follows design section 4 for all 81 x 8 inputs", "integrations/specsmd/src/models/complexity/rubric.test.ts::complexity rubric > level depends only on the distinct risk flag set (property)"] }
  "complexity-rubric#AC-2": { tests: ["integrations/specsmd/src/models/complexity/rubric.test.ts::complexity rubric > missing complexity block defaults to medium"] }
  "complexity-rubric#AC-3": { tests: ["integrations/specsmd/src/models/complexity/rubric.test.ts::complexity rubric > score outside 1..3 fails naming the field"] }
  "complexity-rubric#AC-4": { tests: ["integrations/specsmd/src/models/complexity/rubric.test.ts::complexity rubric > calibration bolts resolve to medium and high"] }
  "complexity-rubric#EC-1": { tests: ["integrations/specsmd/src/models/complexity/rubric.test.ts::complexity rubric > unknown risk flag fails"] }
  "complexity-rubric#EC-2": { tests: ["integrations/specsmd/src/models/complexity/rubric.test.ts::complexity rubric > duplicate risk flags are counted once"] }
  "layered-precedence-merge#AC-1": { tests: ["integrations/specsmd/src/models/resolve/merge.test.ts::layer merge > higher layer wins for each pair and provenance names it", "integrations/specsmd/src/models/resolve/merge.test.ts::layer merge > catalogue alone supplies the tier and no model", "integrations/specsmd/src/models/resolve/merge.test.ts::layer merge > bolt models default to medium without a pin", "integrations/specsmd/src/models/resolve/merge.test.ts::layer merge > bolt models carry the stored level and a valid pin", "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > resolves a stage to the full assignment", "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > stored bolt level selects the tier and is reported", "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > bolt pin and personal stage provenance are reported", "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > client comes from the option, the personal file, the project default or the catalogue", "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > client absent from the catalogue is a validation error", "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > personal tier override replaces the project candidates", "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > frozen entry is returned with source frozen"] }
  "layered-precedence-merge#AC-2": { tests: ["integrations/specsmd/src/models/resolve/merge.test.ts::layer merge > project fixed tier overrides catalogue by_complexity at every level", "integrations/specsmd/src/models/resolve/merge.test.ts::layer merge > by_complexity of a layer selects the tier of the level"] }
  "layered-precedence-merge#AC-3": { tests: ["integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > effort falls back to personal tier effort then tier_effort", "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > derived effort follows the tier actually used"] }
  "layered-precedence-merge#AC-4": { tests: ["integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > verify role without discovery resolves to its definition", "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > other stage without discovery exits 3", "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > explicit allowed model is returned without discovery"] }
  "layered-precedence-merge#AC-5": { tests: ["integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > serialized resolution is byte identical", "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > serialization sorts keys at every level and keeps array order", "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > serialized resolution is identical across calls and key insertion orders (property)"] }
  "layered-precedence-merge#EC-1": { tests: ["integrations/specsmd/src/models/resolve/merge.test.ts::layer merge > unknown personal stage key is a validation error"] }
  "layered-precedence-merge#EC-2": { tests: ["integrations/specsmd/src/models/resolve/merge.test.ts::layer merge > pin with stages applies only to listed stages", "integrations/specsmd/src/models/resolve/merge.test.ts::layer merge > invalid pin is a validation error"] }
  "constraint-clamping#AC-1": { tests: ["integrations/specsmd/src/models/resolve/constraints.test.ts::constraint clamping > personal tier below min_tier is clamped with a note", "integrations/specsmd/src/models/resolve/constraints.test.ts::constraint clamping > constraints of another stage do not apply", "integrations/specsmd/src/models/resolve/constraints.test.ts::constraint clamping > clamped tier lies within the bounds (property)"] }
  "constraint-clamping#AC-2": { tests: ["integrations/specsmd/src/models/resolve/constraints.test.ts::constraint clamping > forbidden explicit model is dropped and tier candidates are used", "integrations/specsmd/src/models/resolve/constraints.test.ts::constraint clamping > explicit model outside the lists is dropped with the list name"] }
  "constraint-clamping#AC-3": { tests: ["integrations/specsmd/src/models/resolve/constraints.test.ts::constraint clamping > allowed_models keeps only allowed candidates"] }
  "constraint-clamping#EC-1": { tests: ["integrations/specsmd/src/models/resolve/constraints.test.ts::constraint clamping > equal min_tier and max_tier force the tier", "integrations/specsmd/src/models/resolve/constraints.test.ts::constraint clamping > stage bounds default to the full scale and reject inverted bounds"] }
  "constraint-clamping#EC-2": { tests: ["integrations/specsmd/src/models/resolve/constraints.test.ts::constraint clamping > all candidates forbidden falls back to another tier"] }
  "unavailable-model-fallback#AC-1": { tests: ["integrations/specsmd/src/models/resolve/availability.test.ts::availability fallback > first available candidate of the tier is chosen without a note", "integrations/specsmd/src/models/resolve/availability.test.ts::availability fallback > nearest-higher falls back from standard to deep within max_tier", "integrations/specsmd/src/models/resolve/availability.test.ts::availability fallback > default policy is nearest-higher"] }
  "unavailable-model-fallback#AC-2": { tests: ["integrations/specsmd/src/models/resolve/availability.test.ts::availability fallback > nearest-lower walks down within min_tier"] }
  "unavailable-model-fallback#AC-3": { tests: ["integrations/specsmd/src/models/resolve/availability.test.ts::availability fallback > fail policy and exhausted walk exit 3 naming stage tier and models"] }
  "unavailable-model-fallback#AC-4": { tests: ["integrations/specsmd/src/models/resolve/availability.test.ts::availability fallback > resolved model respects personal availability for any policy (property)"] }
  "unavailable-model-fallback#EC-1": { tests: ["integrations/specsmd/src/models/resolve/availability.test.ts::availability fallback > unsupported tier without models is treated as empty"] }
  "unavailable-model-fallback#EC-2": { tests: ["integrations/specsmd/src/models/resolve/availability.test.ts::availability fallback > empty available_models fails every stage with exit 3"] }
  "bolt-assignment-freeze#AC-1": { tests: ["integrations/specsmd/src/models/resolve/freeze.test.ts::bolt assignment freeze > freeze lists every stage of each bolt type", "integrations/specsmd/src/models/resolve/freeze.test.ts::bolt assignment freeze > unknown bolt type is a validation error", "integrations/specsmd/src/models/resolve/freeze.test.ts::bolt assignment freeze > frozen file keeps the resolution source of each entry"] }
  "bolt-assignment-freeze#AC-2": { tests: ["integrations/specsmd/src/models/resolve/freeze.test.ts::bolt assignment freeze > frozen entry is returned after settings change", "integrations/specsmd/src/models/resolve/freeze.test.ts::bolt assignment freeze > frozen assignment reads back and invalid files are rejected"] }
  "bolt-assignment-freeze#AC-3": { tests: ["integrations/specsmd/src/models/resolve/freeze.test.ts::bolt assignment freeze > second freeze without force exits 5 and keeps the file"] }
  "bolt-assignment-freeze#EC-1": { tests: ["integrations/specsmd/src/models/resolve/freeze.test.ts::bolt assignment freeze > failure of one stage writes nothing and lists the stage"] }
properties:
  - { ref: "complexity-rubric#AC-1", test: "integrations/specsmd/src/models/complexity/rubric.test.ts::complexity rubric > level depends only on the distinct risk flag set (property)" }
  - { ref: "layered-precedence-merge#AC-5", test: "integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > serialized resolution is identical across calls and key insertion orders (property)" }
  - { ref: "unavailable-model-fallback#AC-4", test: "integrations/specsmd/src/models/resolve/availability.test.ts::availability fallback > resolved model respects personal availability for any policy (property)" }
  - { ref: "constraint-clamping#AC-1", test: "integrations/specsmd/src/models/resolve/constraints.test.ts::constraint clamping > clamped tier lies within the bounds (property)" }
extensions: {}
```

## Properties

- `complexity-rubric#AC-1`: for any four scores in 1..3 and any list of known flags with repeats, the level is the base raised per the distinct flag count and does not depend on order or repeats - `integrations/specsmd/src/models/complexity/rubric.test.ts::complexity rubric > level depends only on the distinct risk flag set (property)`; generator: four integers 1..3, array of up to 8 flags
- `layered-precedence-merge#AC-5`: serialized resolution is identical across calls and key insertion orders - `integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > serialized resolution is identical across calls and key insertion orders (property)`; generator: per-tier subsets of five ids, unavailable subset, policy, stage key
- `unavailable-model-fallback#AC-4`: a resolved model is never unavailable and is inside `available_models` when set, otherwise `ResolutionError` with exit 3 - `integrations/specsmd/src/models/resolve/availability.test.ts::availability fallback > resolved model respects personal availability for any policy (property)`; generator: per-tier subsets of six ids, unavailable and available lists, policy, tier, bounds
- `constraint-clamping#AC-1`: the clamped tier lies within the bounds and equals the input when inside - `integrations/specsmd/src/models/resolve/constraints.test.ts::constraint clamping > clamped tier lies within the bounds (property)`; generator: any tier, any bounds with min <= max

## Manual Criteria

None.

## Extensions

None.
