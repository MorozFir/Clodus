---
stage: implement
bolt: model-config-schema
created: 2026-10-09T16:55:00Z
---

# Implementation Notes - model-config

## Summary

The configuration layer of model selection was implemented in `integrations/specsmd`: ordered scales, client descriptor
and profile validation with effort mapping and merge, loaders for the project rules file and the personal settings
file, and the Bash guard that keeps the personal file out of git. The stubs were replaced with a hand-written shape
checker over the `yaml` package output; all locked tests of the bolt pass.

## Files Changed

- [x] `integrations/specsmd/src/models/config/scales.ts` - ordered tier, effort and complexity tuples, membership guards, comparison and stepping (null beyond an end).
- [x] `integrations/specsmd/src/models/config/errors.ts` - `ModelConfigError` (exit code 5) whose message names the file, optional line and column, and every issue path and message; the unimplemented-stub sentinel was removed.
- [x] `integrations/specsmd/src/models/config/types.ts` - unchanged.
- [x] `integrations/specsmd/src/models/config/check.ts` - new; shared issue helpers, enum, string, model id and model list checks, forbidden-key and secret-key scans, and the YAML reader (core schema, unique keys, errors and unresolved-tag warnings converted to `ModelConfigError` with line and column, alias limit of 100).
- [x] `integrations/specsmd/src/models/config/stages.ts` - new; validation of stage rules shared by the project and personal layers (known stage keys, tier or by_complexity, effort, model id, interactive).
- [x] `integrations/specsmd/src/models/config/profiles.ts` - model id pattern (re-exported), descriptor and profile validation, tier candidate validation, effort mapping, per-tier profile merge without mutating inputs.
- [x] `integrations/specsmd/src/models/config/project.ts` - schema id `aidlc-models/v1`, empty rule set, validation of all sections including min/max tier order and non-negative prices, loader with missing-file fallback.
- [x] `integrations/specsmd/src/models/config/personal.ts` - schema id `aidlc-models-local/v1`, empty settings, validation (project-only keys, secret-like keys, executor, availability overlap), loader with missing-file fallback.
- [x] `integrations/specsmd/src/hook/local-settings-rule.ts` - lexical guard for `git add` / `git stage` of the personal file.
- [x] `integrations/specsmd/src/hook/bash-rules.ts` - `checkBash` calls the guard first, before the active-views check.
- [x] `integrations/specsmd/src/hook/pre-tool-use.ts` - Bash branch runs the guard before `discoverActive`.
- [x] `integrations/specsmd/src/schema/models-project.schema.json` - JSON Schema (draft 2020-12) of the project rules file.
- [x] `integrations/specsmd/src/schema/models-local.schema.json` - JSON Schema of the personal settings file.
- [x] `.gitignore` - entry `memory-bank/model-selection.local.yaml`.

## Decisions

- **Secret-like keys are scanned before shape validation**: when any key matches the pattern at any depth, the error carries only those issues (path of the key, no value), so no later message can echo a value.
- **Forbidden keys** (`__proto__`, `constructor`, `prototype`) are rejected at any depth in both files; the YAML is parsed with the core schema, so custom tags raise a warning that is turned into a config error.
- **Profiles require all three tiers**: a missing tier, an empty list without `unsupported: true`, or an unknown tier is an issue; this follows "every tier has candidates or is unsupported".
- **Personal tier overrides** are partial (any subset of tiers) but each given tier needs candidates or `unsupported: true`.
- **Guard coverage (D3)**: an explicit path operand is denied with or without force; with force, also `-A`/`--all`, the repository root, a parent directory or a matching glob. Operands are resolved with the tracked directory (`cd`, `git -C`). Short option clusters containing `f` or `A` are honoured. No subprocess is started.
- **Enum messages** list the allowed values and do not echo the offending value; model id messages echo the id because the stories require naming it.

## Deviations

- Two helper modules were added beyond the stub list (`check.ts`, `stages.ts`) to share validation between the project and personal loaders; both are inside `production_globs`.
- `MODEL_ID_PATTERN` is defined in `check.ts` and re-exported from `profiles.ts` to avoid an import cycle.
- `validateTierCandidates` is an additional exported function of `profiles.ts` used by the personal loader.
- JSON Schemas do not express the secret-key rule and stage-key membership; the loaders enforce them (stated in the schema comments).
- Root `vitest.config.ts` added (outside the owned paths, approved by the human after green attempt 1): the profile `test` command runs `npx vitest run` at the repository root, where no configuration existed, so vitest collected fixtures under `memory-bank/**` and used the 5 s default timeout. The root configuration delegates to the project `integrations/specsmd` (`test.projects`), so its include patterns and 30 s timeouts apply. Full suite from the root: 414 files, 2168 tests, 0 failed.

## Conflicts Raised

None

## Green Gate

- green-0-1: exit 3, test step failed on the root runner configuration described in Deviations (memory-bank fixtures collected, 5 s timeouts); build, typecheck and lint passed
- Attempts in this round: 2

## Dependencies Added

None. The `yaml` package was already a dependency.

## Developer Notes

- Full-suite run: the vitest files under `memory-bank/**/*.test.mjs` and fixtures report "No test suite" because they use another runner; two gate loop test files time out only under whole-suite load and pass alone.

## Fix Round 1 (local settings guard)

Findings f-4b7d678ef2b1, f-f329473a7f26, f-56cba70dd38e, f-56e2637e51c2, f-489da6fe5618, f-ca6676758141, f-223ce9a5a884. Only `integrations/specsmd/src/hook/local-settings-rule.ts` changed.

- Pathspecs: a forced add is matched with git semantics (`*` and `?` cross `/`, `[...]` classes, a pattern also matches the parent directories of the file). Pathspec magic is parsed: `:/`, `:(top)`, `:(literal)`, `:(glob)` (matched with the shared glob matcher); exclude magic is skipped; any other magic form is treated as covering when the add is forced.
- Options: long options are resolved against the list of `git add` options, with unambiguous abbreviations as in git (`--forc`, `--for`, `--al`); `--no-ignore-removal` counts as `--all`; an unknown or ambiguous option counts as both force and all; `--pathspec-from-file` with force is denied.
- Working directory: `cd` / `pushd` inside a subshell, pipeline element or background list is restored on leaving the scope (same frame logic as in the git rules). `cd` / `pushd` with options or not exactly one static target, `popd` and non-static targets make the directory unknown; with an unknown directory a forced add is denied when its path could be the file, a parent of it or a pattern, and a non-forced add when the path ends like the file path. Unrelated literal forced adds stay allowed.
- Tests: the four hook test files pass (415 tests); typecheck, eslint and prettier on `src/hook` report nothing. No dependencies added; no conflicts raised.
