---
stage: plan
bolt: model-config-schema
created: 2026-10-09T13:05:00Z
---

# Plan - model-config

## Objective

Deliver the configuration layer of model selection in `integrations/specsmd`: ordered tier, effort and complexity
scales with comparison helpers; client capability descriptors and client profiles with validation, effort mapping and
profile merge; the project rules file `memory-bank/model-selection.yaml` (`aidlc-models/v1`) and the personal settings
file `memory-bank/model-selection.local.yaml` (`aidlc-models-local/v1`) with schemas and loaders; the `.gitignore`
entry and the Bash guard rule that keeps the personal file out of git. Covers stories `tier-effort-scales`,
`client-profiles`, `project-rules-file`, `personal-settings-file`, `local-settings-commit-guard` (FR-1, FR-4, FR-5).

## Criteria

### tier-effort-scales

- `tier-effort-scales#AC-1`: **Given** the scales `fast < standard < deep`, `low < medium < high < max`, `low < medium < high`, **When** a value is compared or stepped up/down, **Then** the result follows the order and stepping beyond an end returns `null`
- `tier-effort-scales#AC-2`: **Given** an unknown tier or effort in any configuration file, **When** the file is validated, **Then** validation fails naming the file, the key path and the allowed values
- `tier-effort-scales#AC-3`: **Given** any pair of tiers, **When** `compare` is called twice with swapped arguments, **Then** the results are opposite (property test)
- `tier-effort-scales#EC-1`: Tier given in another case (`Deep`) -> rejected; values are lower-case
- `tier-effort-scales#EC-2`: Empty string -> rejected

### client-profiles

- `client-profiles#AC-1`: **Given** a profile with `tiers.<tier>.models` lists and an `effort` map, **When** it is validated, **Then** it passes when every tier has candidates or is marked `unsupported: true`
- `client-profiles#AC-2`: **Given** a profile without an `effort` map, **When** effort is mapped, **Then** the mapped effort is `null` (unsupported)
- `client-profiles#AC-3`: **Given** a model id with characters outside `^[A-Za-z0-9._:/@-]+$`, **When** the profile is validated, **Then** validation fails naming the id
- `client-profiles#AC-4`: **Given** a catalogue descriptor with a `models`, `tiers` or `effort` key, **When** the catalogue is validated, **Then** validation fails: model data is only allowed in project and personal layers
- `client-profiles#AC-5`: **Given** a catalogue descriptor and a discovered project profile with a partial personal override of one tier, **When** profiles are merged, **Then** only that tier's list is replaced; other fields come from the catalogue
- `client-profiles#EC-1`: Duplicate model in one tier list -> validation error
- `client-profiles#EC-2`: Same model in two tiers -> allowed

### project-rules-file

- `project-rules-file#AC-1`: **Given** the example of design 2.3, **When** it is loaded, **Then** it validates and returns a typed rule set
- `project-rules-file#AC-2`: **Given** the file is missing, **When** rules are loaded, **Then** an empty rule set is returned without error
- `project-rules-file#AC-3`: **Given** an unknown stage key under `stages` or `constraints.stages`, **When** the file is validated, **Then** validation fails naming the key; the catalogue is the source of known keys
- `project-rules-file#AC-4`: **Given** `min_tier` greater than `max_tier` for a stage, **When** the file is validated, **Then** validation fails naming the stage
- `project-rules-file#AC-5`: **Given** a negative price, **When** the file is validated, **Then** validation fails
- `project-rules-file#EC-1`: YAML syntax error -> exit 5 with line and column
- `project-rules-file#EC-2`: `on_unavailable` other than the three values -> validation error

### personal-settings-file

- `personal-settings-file#AC-1`: **Given** the example of design 2.4, **When** it is loaded, **Then** it validates and returns typed personal settings
- `personal-settings-file#AC-2`: **Given** a project-only key (`constraints`, `prices`, `on_unavailable`, `default_client`), **When** the file is validated, **Then** validation fails naming the key
- `personal-settings-file#AC-3`: **Given** a key matching `/(key|token|secret|password)/i` at any depth, **When** the file is validated, **Then** validation fails without echoing the value
- `personal-settings-file#AC-4`: **Given** both `available_models` and `unavailable_models` contain the same id, **When** the file is validated, **Then** validation fails naming the id
- `personal-settings-file#EC-1`: File missing -> empty personal settings
- `personal-settings-file#EC-2`: `executor` value outside `auto|orca|subagent` -> validation error

### local-settings-commit-guard

- `local-settings-commit-guard#AC-1`: **Given** a fresh clone, **When** `git check-ignore memory-bank/model-selection.local.yaml` runs, **Then** the path is ignored
- `local-settings-commit-guard#AC-2`: **Given** a Bash command `git add memory-bank/model-selection.local.yaml` or `git add -f` of it, **When** the pre-tool-use guard evaluates it, **Then** the command is denied with a reason naming the file
- `local-settings-commit-guard#AC-3`: **Given** `git add -A` while the file exists and is ignored, **When** the guard evaluates it, **Then** the command is allowed (git ignores the file)
- `local-settings-commit-guard#EC-1`: Path given relative to a subdirectory -> normalized and denied
- `local-settings-commit-guard#EC-2`: `git add .` with `-f` -> denied

## Scope

Profile: `ts` (project default).

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default). Non-TypeScript owned files written in
  stage 3 and outside the globs: `integrations/specsmd/src/schema/models-project.schema.json`,
  `integrations/specsmd/src/schema/models-local.schema.json`, `.gitignore` (one entry).
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`,
  `integrations/specsmd/**/test-helpers.*`, `integrations/specsmd/test/**`, `integrations/specsmd/vitest.config.*`).
  Fixtures go to `integrations/specsmd/testdata/models/**` (design 2.3 and 2.4 examples, invalid variants).
- `stub_files` (bodies throw `NotImplementedError` or return zero values; signatures are the contract):
  - `integrations/specsmd/src/models/config/scales.ts`
  - `integrations/specsmd/src/models/config/profiles.ts`
  - `integrations/specsmd/src/models/config/project.ts`
  - `integrations/specsmd/src/models/config/personal.ts`
  - `integrations/specsmd/src/models/config/errors.ts`
  - `integrations/specsmd/src/models/config/types.ts`
  - `integrations/specsmd/src/hook/local-settings-rule.ts`
- Public interfaces touched (names are the starting contract for the test author; final signatures are fixed by the
  stubs):
  - `scales.ts`: constants `TIERS`, `EFFORTS`, `COMPLEXITIES` (readonly ordered tuples); types `Tier`, `Effort`,
    `Complexity`; `isTier/isEffort/isComplexity(value: unknown)`; `compareTier/compareEffort/compareComplexity(a, b)`
    returning a negative number, 0 or a positive number; `stepTier/stepEffort/stepComplexity(value, delta: 1 | -1)`
    returning the neighbour or `null` beyond an end.
  - `errors.ts`: `ModelConfigError extends AidlcError` (code `model-config`, exit code `GATE_EXIT.CONFIG` = 5) with
    `file`, `issues: { path: string; message: string }[]`; `message` names the file, every key path and, for enum
    issues, the allowed values. YAML syntax errors carry `line` and `column`.
  - `profiles.ts`: `MODEL_ID_PATTERN = /^[A-Za-z0-9._:/@-]+$/`; `validateClientDescriptor(value, path)`,
    `validateClientProfile(value, path)` returning issues; `mapEffort(profile, effort): string | null`;
    `mergeProfiles(descriptor, project?, personal?)` returning the effective profile (per-tier replacement, other
    fields from the lower layer).
  - `project.ts`: `PROJECT_SCHEMA = "aidlc-models/v1"`; `loadProjectRules(path, options: { knownStages: ReadonlySet<string> })`
    returning `ProjectRules`; `emptyProjectRules()`; `validateProjectRules(value, file, options)`.
  - `personal.ts`: `LOCAL_SCHEMA = "aidlc-models-local/v1"`; `loadPersonalSettings(path, options)` returning
    `PersonalSettings`; `emptyPersonalSettings()`; `validatePersonalSettings(value, file, options)`.
  - `local-settings-rule.ts`: `LOCAL_SETTINGS_PATH = "memory-bank/model-selection.local.yaml"`;
    `checkLocalSettingsAdd(command: string, ctx: { root: string; cwd: string }): Decision`.
  - `bash-rules.ts`: `checkBash` calls `checkLocalSettingsAdd` first.
  - `pre-tool-use.ts` (Bash branch only, see decision D2): the local-settings rule runs before the active-bolt check.
  - File formats: `memory-bank/model-selection.yaml`, `memory-bank/model-selection.local.yaml`, the two JSON Schemas.

### Decisions made in this plan (approved at CP-A)

- D1 Known stage keys: the catalogue (`model-config-catalog`) does not exist yet, so the loaders take
  `knownStages` as a parameter; tests pass a fixture set. The same check applies to `stages` of the personal file,
  because both layers feed the same resolver.
- D2 Guard independent of an active bolt: `preToolUse` returns allow when no verified bolt is active, so a rule only in
  `checkBash` would protect the file only during a bolt. The rule lives in `src/hook/local-settings-rule.ts`, is called
  from `checkBash` and from the Bash branch of `preToolUse` before `discoverActive`. This touches `pre-tool-use.ts`
  (Bash branch), which design section 1 assigns to `model-delegation-executors` for its Agent branch only; the
  overlap is a few lines in a different branch of the function.
- D3 Coverage rule of the guard: deny when a `git add`/`git stage` invocation (global options `-C`, `-c` honoured,
  path operands resolved against the tracked `cwd` and the repository root) names the file explicitly, with or
  without `-f`; deny when `-f`/`--force` is combined with a pathspec that covers the file (`.`, a parent directory,
  `-A`/`--all`, a glob matching it); allow every other `git add`. No subprocess is started; the guard does not run
  `git check-ignore` (AC-3 assumes the `.gitignore` entry of AC-1).
- D4 Validation follows the existing hand-written shape checker style (no schema library, design D6 of the gate);
  the JSON Schemas are published alongside and a schema test checks that the example files of design 2.3 and 2.4
  satisfy them structurally.
- D5 Secret-like keys (`/(key|token|secret|password)/i`) are rejected by key name at any depth; the message names the
  key path only. Map keys that are model ids (for example under `prices` or `clients.<c>.models`) are checked too in
  the personal file; the project file is not subject to this rule (not in its criteria).

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `tier-effort-scales#AC-1` | `src/models/config/scales.test.ts` :: `compare and step follow the order`, `step beyond an end returns null` | all three scales |
| `tier-effort-scales#AC-2` | `src/models/config/project.test.ts` :: `unknown tier names file, key path and allowed values`; `src/models/config/personal.test.ts` :: `unknown effort names file, key path and allowed values` | |
| `tier-effort-scales#AC-3` | `src/models/config/scales.test.ts` :: `compareTier is antisymmetric (property)` | fast-check |
| `tier-effort-scales#EC-1` | `src/models/config/scales.test.ts` :: `mixed case is rejected` | `isTier("Deep") === false`, and a file with `Deep` fails |
| `tier-effort-scales#EC-2` | `src/models/config/scales.test.ts` :: `empty string is rejected` | |
| `client-profiles#AC-1` | `src/models/config/profiles.test.ts` :: `profile passes when every tier has candidates or is unsupported`, `profile with an empty tier fails` | |
| `client-profiles#AC-2` | `src/models/config/profiles.test.ts` :: `mapEffort returns null without an effort map` | |
| `client-profiles#AC-3` | `src/models/config/profiles.test.ts` :: `model id outside the pattern fails naming the id` | |
| `client-profiles#AC-4` | `src/models/config/profiles.test.ts` :: `catalogue descriptor rejects models, tiers and effort keys` | |
| `client-profiles#AC-5` | `src/models/config/profiles.test.ts` :: `personal override replaces only one tier list` | |
| `client-profiles#EC-1` | `src/models/config/profiles.test.ts` :: `duplicate model in one tier fails` | |
| `client-profiles#EC-2` | `src/models/config/profiles.test.ts` :: `same model in two tiers is allowed` | |
| `project-rules-file#AC-1` | `src/models/config/project.test.ts` :: `design 2.3 example loads as typed rules` | fixture `testdata/models/project-example.yaml` |
| `project-rules-file#AC-2` | `src/models/config/project.test.ts` :: `missing file yields empty rules` | |
| `project-rules-file#AC-3` | `src/models/config/project.test.ts` :: `unknown stage key under stages fails naming the key`, `unknown stage key under constraints.stages fails naming the key` | |
| `project-rules-file#AC-4` | `src/models/config/project.test.ts` :: `min_tier above max_tier fails naming the stage` | |
| `project-rules-file#AC-5` | `src/models/config/project.test.ts` :: `negative price fails` | |
| `project-rules-file#EC-1` | `src/models/config/project.test.ts` :: `yaml syntax error is a config error with line and column` | exit code 5 asserted on the error |
| `project-rules-file#EC-2` | `src/models/config/project.test.ts` :: `on_unavailable outside the three values fails` | |
| `personal-settings-file#AC-1` | `src/models/config/personal.test.ts` :: `design 2.4 example loads as typed settings` | fixture `testdata/models/local-example.yaml` |
| `personal-settings-file#AC-2` | `src/models/config/personal.test.ts` :: `project-only key fails naming the key` | table over the four keys |
| `personal-settings-file#AC-3` | `src/models/config/personal.test.ts` :: `secret-like key fails without echoing the value` | nested key, value is a unique marker absent from the message |
| `personal-settings-file#AC-4` | `src/models/config/personal.test.ts` :: `id in available and unavailable fails naming the id` | |
| `personal-settings-file#EC-1` | `src/models/config/personal.test.ts` :: `missing file yields empty settings` | |
| `personal-settings-file#EC-2` | `src/models/config/personal.test.ts` :: `executor outside auto, orca, subagent fails` | |
| `local-settings-commit-guard#AC-1` | `src/hook/local-settings-rule.test.ts` :: `personal settings path is git-ignored` | runs `git check-ignore --no-index` in the repository root |
| `local-settings-commit-guard#AC-2` | `src/hook/local-settings-rule.test.ts` :: `git add of the file is denied naming it`, `git add -f of the file is denied naming it`; `src/hook/pre-tool-use.test.ts` :: `local settings add is denied without an active bolt` | |
| `local-settings-commit-guard#AC-3` | `src/hook/local-settings-rule.test.ts` :: `git add -A is allowed` | |
| `local-settings-commit-guard#EC-1` | `src/hook/local-settings-rule.test.ts` :: `relative path from a subdirectory is denied` | `cwd` = `<root>/memory-bank`, operand `model-selection.local.yaml`; also `../memory-bank/...` |
| `local-settings-commit-guard#EC-2` | `src/hook/local-settings-rule.test.ts` :: `git add -f . is denied` | |

## Properties

- `tier-effort-scales#AC-3`: For any pair of tiers `a`, `b`, `sign(compareTier(a, b))` SHALL equal `-sign(compareTier(b, a))`.
- `tier-effort-scales#AC-1`: For any scale value `v` and direction `d`, `step(v, d)` SHALL be `null` exactly when `v` is the end of the scale in direction `d`, and otherwise SHALL compare greater than `v` for `d = 1` and less than `v` for `d = -1`.
- `client-profiles#AC-3`: For any string containing a character outside `[A-Za-z0-9._:/@-]`, profile validation with that string as a model id SHALL fail with an issue that names the id.
- `personal-settings-file#AC-3`: For any key matching `/(key|token|secret|password)/i` placed at any depth with any string value, validation SHALL fail and the error message SHALL NOT contain the value.

## Security Surface

- Entry points: YAML files `memory-bank/model-selection.yaml` and `memory-bank/model-selection.local.yaml` (read by
  the loaders); Bash command lines of the `PreToolUse` hook input (`tool_input.command`, `cwd`).
- Trust boundaries: repository files -> typed configuration (strict validation, unknown keys rejected, model ids
  restricted to `^[A-Za-z0-9._:/@-]+$` because they later become subprocess arguments in `model-delegation`);
  hook input -> guard decision.
- Sinks: error messages printed to stderr (must not echo values of secret-like keys); hook decision output; no file
  writes, no subprocess in the loaders or the guard.
- Notes: YAML parsing must not resolve custom tags or produce prototype-polluting keys (`__proto__`); aliases are
  bounded by the `yaml` library defaults (`maxAliasCount`).

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `stub_files` | the seven files listed in Scope | stubs the tests compile against; set through the `verification:` frontmatter of `bolt.md` before re-initialising the loop |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; none. Constraints from standards and design:
`coding-standards.md` (TypeScript strict, `strict-type-checked` eslint, prettier, bilingual `// EN:` / `// RU:`
comments, typed `Error` classes with `cause`, vitest co-located tests), design section 1 (file ownership, exit codes
from `src/shared/exit-codes.ts`, vocabulary rule: no "LLM", "AI", "agent", "assistant" in code and docs; model ids
only as configuration values), design 2.5 (no model ids in `src/**`: the design examples with real ids live under `testdata/models/`; test sources
under `src/**` use neutral placeholder ids such as `model-a`, because a later coverage test scans `src/**`).
