---
stage: plan
bolt: model-resolution-core
created: 2026-10-14T17:10:00Z
---

# Plan - model-resolution

## Objective

Deliver the deterministic core of model resolution (FR-3, FR-6, FR-7): the complexity rubric of design section 4
(`integrations/specsmd/src/models/complexity/**`) and the resolution pipeline of design section 5
(`integrations/specsmd/src/models/resolve/**`): layered precedence merge with per-field provenance, constraint clamping,
availability fallback by `on_unavailable`, byte-stable serialization and the frozen per-bolt assignment
`memory-bank/bolts/<id>/models/assignment.json` (`aidlc-model-assignment/v1`). The library is pure apart from reading
role definitions (definition fallback) and reading or writing the frozen assignment; the CLI `aidlc-models` is bolt
`model-resolution-cli`. Covers stories `complexity-rubric`, `layered-precedence-merge`, `constraint-clamping`,
`unavailable-model-fallback`, `bolt-assignment-freeze`. Carries deferred finding `f-5f3b72e843b4` of bolt
`model-config-schema` (a tier with `unsupported: true` and no `models` list) into candidate computation (D9).

## Criteria

### complexity-rubric

- `complexity-rubric#AC-1`: **Given** each combination of the four scores 1..3 and risk flag sets, **When** the rubric runs, **Then** the level follows design section 4 (table-driven test over all 81 x 8 inputs)
- `complexity-rubric#AC-2`: **Given** no complexity block, **When** the rubric runs, **Then** the level is `medium` with source `defaulted`
- `complexity-rubric#AC-3`: **Given** a score outside 1..3, **When** the rubric runs, **Then** it fails naming the field
- `complexity-rubric#AC-4`: **Given** the bolt `verification-gates-ledger` (3,1,1,2, no risk), **When** the rubric runs, **Then** the level is `medium`; for `verification-gates-review-fixes` (3,2,3,3) it is `high`
- `complexity-rubric#EC-1`: Unknown risk flag -> validation error
- `complexity-rubric#EC-2`: Duplicate risk flags -> counted once

### layered-precedence-merge

- `layered-precedence-merge#AC-1`: **Given** each pair of layers setting the same field, **When** the stage is resolved, **Then** the higher layer wins (personal > bolt pin > project > catalogue) and provenance names it
- `layered-precedence-merge#AC-2`: **Given** a stage with `by_complexity` in the catalogue and a fixed `tier` in the project layer, **When** it is resolved for each level, **Then** the project tier applies for every level
- `layered-precedence-merge#AC-3`: **Given** no layer sets effort for the stage, **When** it is resolved, **Then** effort comes from personal `tiers.<tier>.effort`, else `tier_effort`
- `layered-precedence-merge#AC-4`: **Given** no discovered models for the client, **When** a `verify.*` role is resolved, **Then** the model of its role definition frontmatter is returned with source `definition`; for other stages exit 3 with "run model discovery (model-setup)"
- `layered-precedence-merge#AC-5`: **Given** the same inputs twice, **When** resolution output is serialized, **Then** the bytes are identical
- `layered-precedence-merge#EC-1`: Personal stage key unknown -> validation error from model-config
- `layered-precedence-merge#EC-2`: Pin limited to `stages` list -> applies only to those stages

### constraint-clamping

- `constraint-clamping#AC-1`: **Given** a personal tier below `min_tier`, **When** the stage is resolved, **Then** the tier is clamped to `min_tier` and a note `clamped: <from> -> <to> (min_tier)` is output
- `constraint-clamping#AC-2`: **Given** a model in `forbidden_models` set explicitly by a pin or personal stage, **When** the stage is resolved, **Then** the explicit model is dropped with a note and the tier's candidates are used
- `constraint-clamping#AC-3`: **Given** `allowed_models` set, **When** candidates are computed, **Then** only allowed models remain
- `constraint-clamping#EC-1`: `min_tier` equal to `max_tier` -> tier forced
- `constraint-clamping#EC-2`: All candidates forbidden -> falls to unavailable-model-fallback

### unavailable-model-fallback

- `unavailable-model-fallback#AC-1`: **Given** policy `nearest-higher` and no available candidate in `standard`, **When** resolved, **Then** the first available candidate of `deep` is chosen if within `max_tier`, with note `fallback: standard -> deep`
- `unavailable-model-fallback#AC-2`: **Given** policy `nearest-lower`, **When** resolved, **Then** the walk goes down within `min_tier`
- `unavailable-model-fallback#AC-3`: **Given** policy `fail` or no tier possible within bounds, **When** resolved, **Then** exit 3 with a message naming the stage, the tier and the unavailable models
- `unavailable-model-fallback#AC-4`: **Given** any policy, **When** the resolved model is checked, **Then** it is never in the person's `unavailable_models` nor outside `available_models`
- `unavailable-model-fallback#EC-1`: Profile tier marked unsupported -> treated as empty
- `unavailable-model-fallback#EC-2`: `available_models: []` -> every stage fails with exit 3

### bolt-assignment-freeze

- `bolt-assignment-freeze#AC-1`: **Given** a planned bolt of each type, **When** `freeze` runs, **Then** `models/assignment.json` lists every stage of the bolt type (and `verify.*` for tdd-verified) with full resolution output
- `bolt-assignment-freeze#AC-2`: **Given** a frozen bolt and changed project or personal settings, **When** a stage is resolved with `--bolt`, **Then** the frozen entry is returned with source `frozen`
- `bolt-assignment-freeze#AC-3`: **Given** a frozen bolt, **When** `freeze` runs again without `--force`, **Then** it exits 5 without changing the file
- `bolt-assignment-freeze#EC-1`: Freeze fails for one stage -> nothing is written; exit 3 lists the stage

## Scope

Profile: `ts` (project default).

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default). Owned by this bolt (design section 1):
  `integrations/specsmd/src/models/complexity/**`, `integrations/specsmd/src/models/resolve/**`. No other production
  file is changed; `src/models/config/**` and `src/models/catalog/**` are reused as they are.
- `test_globs`: profile defaults. Tests are co-located (`src/models/complexity/*.test.ts`,
  `src/models/resolve/*.test.ts`, helpers in `src/models/resolve/test-helpers.ts`); fixtures go to
  `integrations/specsmd/testdata/models/resolve/**` (catalogue, project, personal and role definition fixtures,
  bolt directories). Fixture model ids are neutral placeholders (`model-a`, `model-b`, ...) or the ids already in
  `testdata/models/discovery-ids.yaml`; they never appear in production sources (no-model-ids test of
  `model-config-catalog` scans `src/**` except tests and helpers).
- `stub_files` (bodies throw `NotImplementedError` or return zero values; signatures are the contract):
  - `integrations/specsmd/src/models/complexity/rubric.ts`
  - `integrations/specsmd/src/models/resolve/types.ts`
  - `integrations/specsmd/src/models/resolve/errors.ts`
  - `integrations/specsmd/src/models/resolve/bolt.ts`
  - `integrations/specsmd/src/models/resolve/merge.ts`
  - `integrations/specsmd/src/models/resolve/constraints.ts`
  - `integrations/specsmd/src/models/resolve/availability.ts`
  - `integrations/specsmd/src/models/resolve/resolve.ts`
  - `integrations/specsmd/src/models/resolve/freeze.ts`
- Public interfaces (starting contract for the test author; the stubs fix the final signatures):
  - `complexity/rubric.ts`: `RISK_FLAGS = ["security", "data-migration", "public-interface"]` and type `RiskFlag`;
    `ComplexityBlock { avg_complexity; avg_uncertainty; max_dependencies; testing_scope }` (integers 1..3);
    `ComplexitySource = "rubric" | "override" | "defaulted"`;
    `ComplexityAssessment { level: Complexity; source: ComplexitySource; score: number | null; risk: RiskFlag[];
    rationale: string; override_reason: string | null }`;
    `rubricLevel(score: number, riskCount: number): Complexity` (pure table of design section 4);
    `assessComplexity(block: unknown, risk?: unknown): ComplexityAssessment` (validates its input; `undefined` or
    `null` block -> defaulted). Invalid input throws `ModelConfigError` (exit 5) whose issue path names the field
    (`complexity.<field>`, `models.complexity.risk[<i>]`); file name in the error is `bolt.md`.
  - `resolve/types.ts`: `Layer = "catalogue" | "project" | "pin" | "personal"`;
    `TierSource = Layer`; `EffortSource = Layer | "personal-tier" | "tier_effort"`;
    `ModelSource = "project" | "pin" | "personal" | "profile" | "definition"`;
    `Pin { tier?: Tier; model?: string; effort?: Effort; stages?: string[] }`;
    `BoltModels { complexity: { level: Complexity; source: ComplexitySource }; pin: Pin | null }`;
    `Assignment { stage; client; tier: Tier; model: string; effort: Effort; client_effort: string | null;
    complexity: { level; source }; provenance: { tier: TierSource; effort: EffortSource; model: ModelSource };
    notes: string[]; source: "resolved" | "definition" | "frozen" }`;
    `ResolveContext { catalogue: Catalogue; project: ProjectRules; personal: PersonalSettings; agentsDir: string;
    client?: string; bolt?: BoltModels; frozen?: FrozenAssignment | null }`;
    `FrozenAssignment { schema: "aidlc-model-assignment/v1"; bolt: string; created: string;
    stages: Record<string, Assignment> }`.
  - `resolve/errors.ts`: `ResolutionError extends AidlcError` with `exitCode` `GATE_EXIT.FAIL` (3), code
    `model-resolution`, fields `stage`, `tier`, `unavailable: string[]` (or `stages: string[]` for freeze).
  - `resolve/bolt.ts`: `readBoltModels(frontmatter: unknown): BoltModels` - reads `models.complexity.level/source`
    and `models.pin` from a parsed `bolt.md` frontmatter; missing block -> `{ level: medium, source: defaulted }`,
    `pin: null`; invalid pin (neither `tier` nor `model`, unknown keys, invalid tier/effort/model id, stage keys not in
    the catalogue when `knownStages` is passed) -> `ModelConfigError` (exit 5).
  - `resolve/merge.ts`: `mergeStage(input: { catalogue; project; personal; pin: Pin | null; stage; level })` returning
    `{ tier: Tier; tierSource: TierSource; effort: Effort | null; effortSource: Layer | null; model: string | null;
    modelSource: "project" | "pin" | "personal" | null }` - layer merge only, before constraints and availability.
  - `resolve/constraints.ts`: `stageBounds(project, stage): { min: Tier; max: Tier }` (defaults `fast`..`deep`;
    `min_tier` above `max_tier` -> `ModelConfigError`); `clampTier(tier, bounds): { tier; note: string | null }`;
    `checkExplicitModel(model, project, personal): { model: string | null; note: string | null }`;
    `filterCandidates(models, project, personal): string[]`.
  - `resolve/availability.ts`: `tierCandidates(profile: EffectiveProfile, tier): string[]` (D9);
    `selectModel(input: { stage; tier; bounds; policy: OnUnavailable; profile; project; personal })` returning
    `{ tier; model; note: string | null }` or throwing `ResolutionError`.
  - `resolve/resolve.ts`: `resolveStage(context: ResolveContext, stage: string): Assignment`;
    `serializeAssignment(value: Assignment | FrozenAssignment): string` (JSON, keys sorted at every level, two-space
    indent, trailing newline).
  - `resolve/freeze.ts`: `ASSIGNMENT_SCHEMA = "aidlc-model-assignment/v1"`; `ASSIGNMENT_FILE = "models/assignment.json"`
    (relative to the bolt directory); `boltTypeStages(boltType: string): string[]`;
    `freezeBolt(context: ResolveContext & { boltDir: string; boltId: string; boltType: string; force?: boolean;
    now?: () => Date }): Promise<FrozenAssignment>`; `readFrozenAssignment(boltDir: string): FrozenAssignment | null`
    (missing file -> `null`; invalid file -> `ModelConfigError`).

### Decisions made in this plan (approved at CP-A)

- D1 Rubric rationale (generated, not free text): no risk `score <s> (<a>+<b>+<c>+<d>) -> <base>`; one flag
  `score <s> (<a>+<b>+<c>+<d>), risk <flag> -> <base>+1`; two or more flags
  `score <s> (<a>+<b>+<c>+<d>), risk <flag>, <flag> -> high` (flags deduplicated and sorted). One flag raises `high`
  to `high`. Defaulted: `score: null`, `risk: []`, rationale `no complexity block -> medium (defaulted)`. Scores must be
  integers 1..3; a missing field, a non-integer and a value outside 1..3 are errors naming the field.
- D2 Resolution uses the stored level of `bolt.md` (`models.complexity.level`), not a recomputation (design 5:
  `level = bolt.models.complexity.level or medium(defaulted)`); no bolt -> `medium` / `defaulted`.
- D3 Precedence: layers low -> high `catalogue`, `project`, `pin`, `personal`. Tier = last layer with `tier` or
  `by_complexity[level]` (a layer's `tier` beats its own `by_complexity`). A pin with `stages` applies only to the
  listed stages. Model = last layer with an explicit `model` for the stage: project stage rule (`StageRule.model`,
  accepted by the project schema), pin, personal stage; the catalogue carries no models. Design 5 names the pin and
  the personal stage; the project stage rule is included because its schema accepts `model` and AC-1 requires every
  pair of layers that set the same field to follow the precedence.
- D4 Effort: last layer that sets `effort` for the stage (the catalogue entry counts as a layer); else personal
  `tiers.<final tier>.effort` (`personal-tier`); else `catalogue.tier_effort[<final tier>]` (`tier_effort`). "Final
  tier" is the tier after clamping and fallback, so a derived effort follows the tier actually used. `client_effort`
  is `mapEffort(profile, effort)` (`null` when unsupported).
- D5 Constraints after the merge: tier clamped to `[min_tier, max_tier]` of `constraints.stages.<stage>` with note
  `clamped: <from> -> <to> (min_tier|max_tier)`. An explicit model in `forbidden_models`, outside a non-null
  `allowed_models`, in the person's `unavailable_models` or outside a non-null `available_models` is dropped with note
  `dropped: <model> (<list name>)` and the tier candidates are used (AC-4 of unavailable-model-fallback holds for
  explicit models too).
- D6 Client = `context.client`, else `personal.client`, else `project.default_client`, else the first client key of
  the catalogue in file order. A client absent from the catalogue -> `ModelConfigError` (exit 5) naming it. Effective
  profile = `mergeProfiles(catalogue.clients[client], project.clients[client], personal.clients[client])`.
- D7 Missing discovery = the effective profile has no tier with candidates (no project profile for the client and no
  personal override). Then: an explicit allowed model is still returned (source `resolved`, provenance of its layer); otherwise a `verify.*` stage returns `resolveFromDefinition` (source `definition`, provenance model
  `definition`, tier/effort from the catalogue with provenance `catalogue`), and any other stage throws
  `ResolutionError` (exit 3) whose message contains `run model discovery (model-setup)`.
- D8 Availability walk: candidates of a tier = `tierCandidates` minus `unavailable_models`, intersected with a
  non-null `available_models`, minus `forbidden_models`, intersected with a non-null `allowed_models`, in profile
  order; the first remaining is chosen. Empty -> `nearest-higher` steps up to `bounds.max`, `nearest-lower` steps down
  to `bounds.min`, `fail` does not walk. Note `fallback: <from> -> <to>`. Exhausted -> `ResolutionError` (exit 3)
  message `stage <stage>: no available model for tier <tier> (unavailable: <ids or none>)`, listing the excluded
  candidates of every tier tried, sorted. Default policy `nearest-higher`.
- D9 Finding `f-5f3b72e843b4`: `tierCandidates` returns `[]` for a missing tier, a tier with `unsupported: true` and a
  tier without a `models` list, so the validated shape `{ unsupported: true }` never reaches `models.length` or an
  iteration of `undefined`; tested with a profile whose tier has `unsupported: true` and no `models`.
- D10 Serialization: `serializeAssignment` sorts object keys recursively (arrays keep order), `JSON.stringify` with
  two spaces, trailing `\n`; `notes` keep pipeline order (clamp, dropped, fallback). No timestamps inside an
  `Assignment`; `created` only in `FrozenAssignment`, from the injectable `now`.
- D11 Freeze: stages of a bolt type = the catalogue keys mapped from that type's headings in `STAGE_MAPPING`
  (`src/models/catalog/coverage.ts`) plus, for `tdd-verified-construction-bolt`, all six `verify.*` roles; unknown
  bolt type -> `ModelConfigError` (exit 5). All stages are resolved before any write; one or more failures ->
  `ResolutionError` (exit 3) naming every failed stage, no file written. Existing file without `force` ->
  `ModelConfigError` (exit 5), file unchanged. Write with `writeAtomic` (`src/shared/fs-atomic.ts`), parent directory
  created. Frozen entries keep their resolution source; `resolveStage` with `context.frozen` containing the stage
  returns the stored entry with `source: "frozen"` and ignores the layers.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `complexity-rubric#AC-1` | `src/models/complexity/rubric.test.ts` :: `rubric level follows design section 4 for all 81 x 8 inputs` | table built independently in the test from design 4 |
| `complexity-rubric#AC-2` | `rubric.test.ts` :: `missing complexity block defaults to medium` | `undefined` and `null` |
| `complexity-rubric#AC-3` | `rubric.test.ts` :: `score outside 1..3 fails naming the field` | 0, 4, 2.5, string, missing field |
| `complexity-rubric#AC-4` | `rubric.test.ts` :: `calibration bolts resolve to medium and high` | |
| `complexity-rubric#EC-1` | `rubric.test.ts` :: `unknown risk flag fails` | |
| `complexity-rubric#EC-2` | `rubric.test.ts` :: `duplicate risk flags are counted once` | |
| `layered-precedence-merge#AC-1` | `src/models/resolve/merge.test.ts` :: `higher layer wins for each pair and provenance names it` | tier, effort, model per pair |
| `layered-precedence-merge#AC-2` | `merge.test.ts` :: `project fixed tier overrides catalogue by_complexity at every level` | |
| `layered-precedence-merge#AC-3` | `src/models/resolve/resolve.test.ts` :: `effort falls back to personal tier effort then tier_effort` | |
| `layered-precedence-merge#AC-4` | `resolve.test.ts` :: `verify role without discovery resolves to its definition`, `other stage without discovery exits 3` | fixture role definitions |
| `layered-precedence-merge#AC-5` | `resolve.test.ts` :: `serialized resolution is byte identical` | plus property |
| `layered-precedence-merge#EC-1` | `merge.test.ts` :: `unknown personal stage key is a validation error` | via `loadPersonalSettings` |
| `layered-precedence-merge#EC-2` | `merge.test.ts` :: `pin with stages applies only to listed stages` | |
| `constraint-clamping#AC-1` | `src/models/resolve/constraints.test.ts` :: `personal tier below min_tier is clamped with a note` | through `resolveStage` |
| `constraint-clamping#AC-2` | `constraints.test.ts` :: `forbidden explicit model is dropped and tier candidates are used` | pin and personal |
| `constraint-clamping#AC-3` | `constraints.test.ts` :: `allowed_models keeps only allowed candidates` | |
| `constraint-clamping#EC-1` | `constraints.test.ts` :: `equal min_tier and max_tier force the tier` | |
| `constraint-clamping#EC-2` | `constraints.test.ts` :: `all candidates forbidden falls back to another tier` | |
| `unavailable-model-fallback#AC-1` | `src/models/resolve/availability.test.ts` :: `nearest-higher falls back from standard to deep within max_tier` | plus refusal when `max_tier: standard` |
| `unavailable-model-fallback#AC-2` | `availability.test.ts` :: `nearest-lower walks down within min_tier` | |
| `unavailable-model-fallback#AC-3` | `availability.test.ts` :: `fail policy and exhausted walk exit 3 naming stage tier and models` | |
| `unavailable-model-fallback#AC-4` | `availability.test.ts` :: `resolved model respects personal availability for any policy` | property test |
| `unavailable-model-fallback#EC-1` | `availability.test.ts` :: `unsupported tier without models is treated as empty` | D9 |
| `unavailable-model-fallback#EC-2` | `availability.test.ts` :: `empty available_models fails every stage with exit 3` | |
| `bolt-assignment-freeze#AC-1` | `src/models/resolve/freeze.test.ts` :: `freeze lists every stage of each bolt type` | four bolt types, temp dirs |
| `bolt-assignment-freeze#AC-2` | `freeze.test.ts` :: `frozen entry is returned after settings change` | |
| `bolt-assignment-freeze#AC-3` | `freeze.test.ts` :: `second freeze without force exits 5 and keeps the file` | byte comparison |
| `bolt-assignment-freeze#EC-1` | `freeze.test.ts` :: `failure of one stage writes nothing and lists the stage` | |

Test ids in `vc-02-test-plan.md`: repository-relative path + `::` + `describe` and `it` titles joined with ` > `.
Titles are literal strings; a property test has a plain example assertion before `fc.assert`.

## Properties

- `complexity-rubric#AC-1`: For any four integer scores in 1..3 and any list of known risk flags (with repeats), the
  level SHALL equal `base(score)` raised per the distinct flag count, and SHALL not depend on flag order or repeats.
- `layered-precedence-merge#AC-5`: For any valid context and stage that resolves, `serializeAssignment(resolveStage(...))`
  SHALL be identical across two calls and across key insertion orders of the input layers.
- `unavailable-model-fallback#AC-4`: For any profile, availability lists, policy and bounds, a resolved model SHALL
  not be in `unavailable_models` and SHALL be in `available_models` when that list is non-null; otherwise resolution
  SHALL throw `ResolutionError` with exit code 3.
- `constraint-clamping#AC-1`: For any merged tier and bounds with `min <= max`, the resolved tier before fallback SHALL
  lie within the bounds.

## Security Surface

- Entry points: parsed layers (`Catalogue`, `ProjectRules`, `PersonalSettings` - validated by the reused loaders),
  `bolt.md` frontmatter (`models.complexity`, `models.pin` - validated here), role definition files (via
  `resolveFromDefinition`), `models/assignment.json` (read back by `readFrozenAssignment`).
- Trust boundaries: the personal file is under the developer's control and must not bypass project constraints
  (constraint-clamping); the frozen file is repository content and is validated before use (schema, stage keys,
  tier/effort scales, model id pattern).
- Sinks: returned model id and effort string (later executor arguments in `model-delegation` - must satisfy
  `MODEL_ID_PATTERN`); file write of `assignment.json` inside the bolt directory (path built from the given bolt
  directory and a constant relative path, atomic write); error messages (stage keys and model ids only).
- Notes: no subprocess; no network; stage keys are never used as path segments.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `stub_files` | the nine files listed in Scope | stubs the tests compile against; set through the `verification:` frontmatter of `bolt.md` before `aidlc-gate init` |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; none. Constraints: `coding-standards.md` (TypeScript strict,
bilingual `// EN:` / `// RU:` comments, typed errors, vitest co-located tests), design section 1 (file ownership),
design 2.3-2.5, 4 and 5, bolt `model-config-schema` (reuse `ModelConfigError`, scales, `mergeProfiles`, `mapEffort`,
loaders), bolt `model-config-catalog` (reuse `Catalogue`, `stageDefault`, `resolveFromDefinition`, `STAGE_MAPPING`).
Deferred finding `f-5f3b72e843b4` is handled by D9.

## Round 1 Decisions (extra round granted by Egor Morozov, delegated)

`aidlc-gate decide` escalated round 1 with `decision-needed` (no load-bearing finding). Decisions, taken by the
recommended option:

- D12 (`f-00820611ab6b`, `f-f015b6248e82`): the definition fallback of a `verify.*` stage follows the same pipeline as
  a resolved stage for tier and effort: the merged tier is clamped to the stage bounds (note `clamped: ...`), effort
  follows D4 (last layer, else `personal-tier`, else `tier_effort` of the final tier, with that provenance); only the
  model comes from the role definition (provenance `definition`, source `definition`).
- D13 (`f-2fa1399e9596`): `min_tier`/`max_tier` also constrain explicit models. An explicit model that the effective
  profile lists only in tiers outside the stage bounds is dropped with note `dropped: <model> (min_tier)` or
  `dropped: <model> (max_tier)` and the candidates of the clamped tier are used; a model listed in a tier inside the
  bounds, or in no tier of the profile, is kept.
- D14 (`f-6ab258e6f2bc`, `f-c7c932cf2f95`, `f-4bdc0166eefc`): `bolt.md` validation rejects a present non-mapping
  `models` value (path `models`), an empty `pin.stages` list, and a pin model id starting with `-`.
- D15 (`f-2c124b0b5f7d`, `f-799f2b6d98ef`, `f-4bdc0166eefc`): `readFrozenAssignment` validates every entry fully:
  `stage` equals its key and is a catalogue-form stage key, `client` non-empty string, `client_effort` string or
  `null`, `tier`/`effort` on the scales, `model` matching `MODEL_ID_PATTERN` and not starting with `-`,
  `complexity.level`/`source` on their scales, `provenance` values in their enums, `notes` a list of strings,
  `source` one of `resolved`/`definition`; `bolt` and `created` strings. Any violation -> `ModelConfigError` (exit 5).
- D16 (`f-50dc06865d28`): when the definition model is rejected by a list, the `ResolutionError` message also carries
  the `dropped: <model> (<list>)` reason.
- D17 (`f-ef1c693e86c6`): without `force`, the final rename of `assignment.json` is exclusive (the file is created
  with no-replace semantics); a file that appeared after the existence check -> `ModelConfigError` (exit 5), the
  other file unchanged.
- Test strength (`f-764ba5fa4614`, `f-2f7396639d28`): add an effort precedence case where the higher layer holds the
  lower effort, and a definition-path case with the definition model in `unavailable_models` / outside
  `available_models`.
- `f-8e6efecf638c` (`MODEL_ID_PATTERN` in `src/models/config/check.ts`, owned by bolt `model-config-schema`): the
  resolve inputs of this bolt are covered by D14/D15; the shared pattern itself stays unchanged here and is deferred
  to a model-config follow-up.
- Conflict `c-ebddd7e6bef8` (resolved `test-wrong` by Egor Morozov, delegated): D12 supersedes the provenance part of
  D7. On the definition path the effort provenance follows D4 (`catalogue` only when the catalogue entry sets
  `effort`; otherwise `personal-tier` or `tier_effort`). The epoch 1 test
  `resolve.test.ts::stage resolution > verify role without discovery resolves to its definition` is amended to expect
  `tier_effort` for `verify.implementer`.
