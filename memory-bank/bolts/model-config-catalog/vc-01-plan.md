---
stage: plan
bolt: model-config-catalog
created: 2026-10-14T16:05:00Z
---

# Plan - model-config

## Objective

Deliver the built-in stage catalogue of model selection: the overlay file `.specsmd/aidlc/model-catalog.yaml`
(`aidlc-models-catalog/v1`) with the default table of design section 3 and the `claude-code` and `codex` capability
descriptors of design 2.2 (no model ids), its overlay entry in `vendor/specsmd/UPSTREAM.yaml`, the catalogue loader,
the definition-model fallback of the six `verify.*` roles, and the coverage check that ties the catalogue to the
AI-DLC bolt types, skills and role definitions (`integrations/specsmd/src/models/catalog/**`). Covers stories
`built-in-stage-catalogue` and `catalogue-coverage-check` (FR-2, part of FR-14).

## Criteria

### built-in-stage-catalogue

- `built-in-stage-catalogue#AC-1`: **Given** the catalogue, **When** it is validated, **Then** every entry has either `tier` or a complete `by_complexity` map, and every profile passes FR-1 validation
- `built-in-stage-catalogue#AC-2`: **Given** the catalogue with no project or personal layer and complexity `medium`, **When** the six `verify.*` roles are resolved without discovered models, **Then** they resolve to their definition frontmatter (`opus` x5, `sonnet` for the implementer) with source `definition`
- `built-in-stage-catalogue#AC-3`: **Given** the overlay list of `vendor/specsmd/UPSTREAM.yaml`, **When** `aidlc-sync verify` runs, **Then** it passes with the catalogue as an overlay file
- `built-in-stage-catalogue#AC-4`: **Given** the catalogue and `src/**`, **When** the no-hard-coded-ids test runs with the fixture discovery ids, **Then** none of them occurs
- `built-in-stage-catalogue#EC-1`: A stage key not in the `<phase>.<scope>.<stage>` form -> validation error
- `built-in-stage-catalogue#EC-2`: A `by_complexity` map missing `high` -> validation error

### catalogue-coverage-check

- `catalogue-coverage-check#AC-1`: **Given** stage headings of all bolt type files and role definitions `.claude/agents/aidlc-*.md`, **When** the coverage test runs, **Then** each maps to exactly one catalogue key via a fixed mapping table, and the test fails listing missing keys
- `catalogue-coverage-check#AC-2`: **Given** a catalogue key not referenced by any definition, **When** the coverage test runs, **Then** the test fails listing the orphan key
- `catalogue-coverage-check#AC-3`: **Given** the `model:` frontmatter of each `aidlc-*` role, **When** compared with the catalogue at complexity `medium`, **Then** they are equal
- `catalogue-coverage-check#EC-1`: Optional stage (ddd ADR) -> still requires a key

## Scope

Profile: `ts` (project default).

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default). Non-TypeScript owned files written in
  stage 3 and outside the globs (design section 1): `.specsmd/aidlc/model-catalog.yaml` (new overlay file) and
  `vendor/specsmd/UPSTREAM.yaml` (one entry in the `overlay` list only).
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`,
  `integrations/specsmd/**/test-helpers.*`, `integrations/specsmd/test/**`, `integrations/specsmd/vitest.config.*`).
  Fixtures go to `integrations/specsmd/testdata/models/catalog/**` (invalid catalogue variants, a fixture tree of
  definitions for the missing/orphan cases) and `integrations/specsmd/testdata/models/discovery-ids.yaml` (fixture
  discovery ids).
- `stub_files` (bodies throw `NotImplementedError` or return zero values; signatures are the contract):
  - `integrations/specsmd/src/models/catalog/types.ts`
  - `integrations/specsmd/src/models/catalog/catalogue.ts`
  - `integrations/specsmd/src/models/catalog/definition.ts`
  - `integrations/specsmd/src/models/catalog/coverage.ts`
- Public interfaces touched (names are the starting contract for the test author; final signatures are fixed by the
  stubs):
  - `types.ts`: `StageEntry { tier?: Tier; by_complexity?: Record<Complexity, Tier>; effort?: Effort; interactive?: boolean }`;
    `Catalogue { schema; tier_effort: Record<Tier, Effort>; clients: Record<string, ClientDescriptor>; stages: Record<string, StageEntry> }`
    (`ClientDescriptor` reused from `src/models/config/types.ts`).
  - `catalogue.ts`: `CATALOGUE_SCHEMA = "aidlc-models-catalog/v1"`; `CATALOGUE_PATH = ".specsmd/aidlc/model-catalog.yaml"`
    (repository-relative); `STAGE_KEY_PATTERN` (`<phase>.<stage>` or `<phase>.<scope>.<stage>`, lower-case kebab
    segments); `validateCatalogue(value, file): Catalogue` throwing `ModelConfigError` (exit 5) with every issue;
    `loadCatalogue(path): Catalogue` (a missing file is a `ModelConfigError`, because the catalogue is shipped, unlike
    the optional layers); `loadBuiltinCatalogue(root): Catalogue`; `catalogueStageKeys(catalogue): ReadonlySet<string>`
    (the `knownStages` input of the project and personal loaders); `stageDefault(catalogue, stage, complexity)`
    returning `{ tier, effort, interactive }` (effort from the entry, else `tier_effort[tier]`; `interactive` false
    when absent) or `null` for an unknown stage.
  - `definition.ts`: `ROLE_PREFIX = "aidlc-"`; `roleStageKey(roleName)` (`aidlc-test-author` -> `verify.test-author`);
    `readDefinitionModel(agentsDir, stage): string | null` (the `model:` frontmatter of `<agentsDir>/aidlc-<role>.md`);
    `resolveFromDefinition(catalogue, stage, complexity, { agentsDir })` returning
    `{ stage, tier, effort, model, source: "definition" }` for a `verify.*` stage, `null` for any other stage.
  - `coverage.ts`: `STAGE_MAPPING` (fixed table: bolt type file + stage heading -> key; skill file -> key; role
    definition -> key); `NON_STAGE_SKILLS` (skill files that are menus, listings or setup and carry no stage);
    `checkCoverage({ root, catalogue })` returning `{ missing: string[]; orphans: string[]; unmapped: string[] }`
    (sorted); `formatCoverage(result): string` listing each missing, orphan and unmapped entry by name.
  - File formats: `.specsmd/aidlc/model-catalog.yaml` (design 2.2), overlay list of `vendor/specsmd/UPSTREAM.yaml`.

### Decisions made in this plan (approved at CP-A)

- D1 Sources of the coverage check: (a) every `### Stage N: <name>` heading of every
  `.specsmd/aidlc/templates/construction/bolt-types/*.md`; (b) every `.claude/agents/aidlc-*.md`; (c) every skill file
  `.specsmd/aidlc/skills/**/*.md`. Each source maps to exactly one key through `STAGE_MAPPING`; a skill file listed in
  `NON_STAGE_SKILLS` maps to none. A source with no mapping (new heading, new role, new skill not classified) is
  reported as `unmapped`; a mapped key absent from the catalogue as `missing`; a catalogue key no source maps to as
  `orphan`. The check fails on any of the three.
- D2 Mapping of the tdd-verified bolt type: `Plan` -> `construction.tdd.plan`, `Test` -> `verify.test-author`,
  `Implement` -> `verify.implementer`, `Verify` -> `verify.functional-verifier`, `Report` -> `construction.tdd.report`.
  The design table has no `construction.tdd.test/implement/verify` keys, because those stages are executed by the
  verification-loop roles; `Verify` maps to the conformance reviewer, the other three verify roles are covered by
  their role definitions.
- D3 Skill mapping: `master/route-request.md` -> `master.route`; `inception/requirements.md`, `context.md`,
  `units.md`, `story-create.md` (-> `inception.stories`), `bolt-plan.md`, `review.md`; `operations/build.md`,
  `deploy.md`, `verify.md`, `monitor.md`. Non-stage skills: construction `bolt-list`, `bolt-replan`, `bolt-start`,
  `bolt-status`, `navigator`, `prototype-apply`; inception `intent-create`, `intent-list`, `navigator`,
  `vibe-to-spec`; master `analyze-context`, `answer-question`, `explain-flow`, `project-init`; operations `navigator`.
- D4 Catalogue content is exactly the design section 3 table (approved at CP3, Q2): 29 keys; fixed-tier rows carry
  `tier` and `effort`; complexity rows carry `by_complexity` and no `effort`; `interactive: true` only for
  `master.route`, `inception.requirements`, `inception.review`, `operations.deploy`; `tier_effort` and `clients` as
  in design 2.2.
- D5 No-hard-coded-ids scan: fixture discovery ids are read from `testdata/models/discovery-ids.yaml` (the ids of
  `testdata/models/project-example.yaml` plus the CP3 research ids of design section 10 Q3). Scanned files: the
  catalogue and every file under `integrations/specsmd/src/**` except test sources (`*.test.ts`, `test-helpers.*`),
  which hold fixture expectations. A match is the id as a whole token (bounded by characters outside
  `[A-Za-z0-9._:/@-]`), case-insensitive.
- D6 AC-2 scope: the bolt delivers the definition fallback (`resolveFromDefinition`) that `model-resolution-core`
  calls when a client has no discovered models; the failure for non-`verify.*` stages ("run model discovery") stays
  in `model-resolution-core` (design 2.5), so this function returns `null` for them.
- D7 AC-3 test runs `verify({ root })` of `src/vendor/verify.ts` on the repository root (the same code path as
  `aidlc-sync verify`) and asserts exit 0 and that the overlay list contains `.specsmd/aidlc/model-catalog.yaml`; it
  fails before the overlay entry exists (orphan file or missing entry).

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `built-in-stage-catalogue#AC-1` | `src/models/catalog/catalogue.test.ts` :: `built-in catalogue validates`, `entry without tier or by_complexity fails`, `invalid client descriptor fails` | loads the real file; descriptors through `validateClientDescriptor` |
| `built-in-stage-catalogue#AC-2` | `src/models/catalog/definition.test.ts` :: `verify roles resolve to their definition model at medium` | real `.claude/agents`; `opus` x5, `sonnet` for the implementer, source `definition` |
| `built-in-stage-catalogue#AC-3` | `src/models/catalog/overlay.test.ts` :: `catalogue is an overlay file and sync verify passes` | D7 |
| `built-in-stage-catalogue#AC-4` | `src/models/catalog/no-model-ids.test.ts` :: `catalogue and sources contain no fixture discovery id` | D5; also asserts the fixture list is non-empty and the catalogue exists |
| `built-in-stage-catalogue#EC-1` | `src/models/catalog/catalogue.test.ts` :: `stage key outside the phase.scope.stage form fails` | |
| `built-in-stage-catalogue#EC-2` | `src/models/catalog/catalogue.test.ts` :: `by_complexity without high fails` | |
| `catalogue-coverage-check#AC-1` | `src/models/catalog/coverage.test.ts` :: `every definition stage maps to a catalogue key`, `missing key is listed` | fixture tree under `testdata/models/catalog/` for the failing case |
| `catalogue-coverage-check#AC-2` | `src/models/catalog/coverage.test.ts` :: `orphan key is listed` | |
| `catalogue-coverage-check#AC-3` | `src/models/catalog/coverage.test.ts` :: `role frontmatter equals the catalogue at medium` | discovery fixture `deep -> opus`, `standard -> sonnet` |
| `catalogue-coverage-check#EC-1` | `src/models/catalog/coverage.test.ts` :: `optional ddd adr stage requires a key` | |

## Properties

- `built-in-stage-catalogue#EC-1`: For any string that does not match `<phase>.<stage>` or `<phase>.<scope>.<stage>`
  (lower-case kebab segments), catalogue validation with that string as a stage key SHALL fail with an issue that
  names the key.
- `built-in-stage-catalogue#AC-1`: For any catalogue key and any complexity, `stageDefault` SHALL return a tier of the
  tier scale and an effort of the effort scale.

## Security Surface

- Entry points: YAML file `.specsmd/aidlc/model-catalog.yaml`; Markdown definition files read by the coverage check
  and the definition fallback (`.claude/agents/aidlc-*.md` frontmatter, bolt type headings, skill paths).
- Trust boundaries: repository files -> typed catalogue (strict validation, unknown keys rejected, reused YAML reader
  with core schema and alias limit); definition frontmatter -> model value returned to the resolver (later used as an
  executor argument, so it must satisfy `MODEL_ID_PATTERN`).
- Sinks: error messages; returned model values; no file writes, no subprocess. `probe_command` and `list_command` of
  the descriptors are data only in this bolt (argument arrays, never executed here).
- Notes: role names map to file paths (`aidlc-<role>.md` inside `agentsDir`); stage keys must not allow path
  traversal into that join.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `stub_files` | the four files listed in Scope | stubs the tests compile against; set through the `verification:` frontmatter of `bolt.md` before `aidlc-gate init` |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; none. Constraints: `coding-standards.md` (TypeScript
strict, bilingual `// EN:` / `// RU:` comments, typed errors, vitest co-located tests), design section 1 (file
ownership; `src/hook/git-hook.ts` belongs to the parallel bolt `model-config-local-precommit` and is not touched),
design 2.2 and 3 (catalogue format and defaults), design 2.5 (no model ids in the catalogue or `src/**`), bolt
`model-config-schema` (reuse `ModelConfigError`, `readYaml`, `check.ts` helpers, `validateClientDescriptor`,
`validateStages` style, scales).
