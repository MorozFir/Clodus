---
stage: implement
bolt: model-config-catalog
created: 2026-10-14T19:30:00Z
---

# Implementation Notes - model-config

## Summary

The four stub files under `integrations/specsmd/src/models/catalog/` now implement the catalogue validator and
loader, the definition-model fallback of the `verify.*` roles and the coverage check. The catalogue file
`.specsmd/aidlc/model-catalog.yaml` carries the 29 keys of design section 3 and the `claude-code` and `codex`
descriptors of design 2.2, and is listed in the overlay of `vendor/specsmd/UPSTREAM.yaml`. All 30 locked tests of the
bolt pass.

## Files Changed

- [x] `integrations/specsmd/src/models/catalog/types.ts` - the interfaces stay; the not-implemented sentinel and its helper are removed.
- [x] `integrations/specsmd/src/models/catalog/catalogue.ts` - `STAGE_KEY_PATTERN`, strict validation of the catalogue (schema id, `tier_effort`, client descriptors through `validateClientDescriptor`, stage keys and entries, forbidden keys), `loadCatalogue`, `loadBuiltinCatalogue`, `catalogueStageKeys`, `stageDefault`.
- [x] `integrations/specsmd/src/models/catalog/definition.ts` - `roleStageKey`, `readDefinitionModel` (frontmatter `model:` of `aidlc-<role>.md`), `resolveFromDefinition`.
- [x] `integrations/specsmd/src/models/catalog/coverage.ts` - `STAGE_MAPPING` (bolt type headings, skills, roles), `NON_STAGE_SKILLS`, `checkCoverage`, `formatCoverage`.
- [x] `.specsmd/aidlc/model-catalog.yaml` - the new overlay file with the default table and the client descriptors; no model ids.
- [x] `vendor/specsmd/UPSTREAM.yaml` - one entry appended to the `overlay` list.

## Decisions

- **Reuse of the configuration helpers**: the validator is built from `rejectUnknown`, `checkTier`, `checkEnum`, `scanForbiddenKeys`, `readYaml` and `validateClientDescriptor` of `models/config`, so error format, exit code 5 and the YAML limits match the other layers.
- **Entry rule**: exactly one of `tier` and `by_complexity` per entry; `by_complexity` needs `low`, `medium` and `high`; `effort` and `interactive` are optional.
- **Stage key pattern**: two or three lower-case kebab segments; the offending key is named in the issue path and message.
- **Definition fallback**: the stage must match `verify.<plain-role-segment>`, so the path join cannot leave the definitions directory; the model value must satisfy `MODEL_ID_PATTERN`; tier and effort come from `stageDefault`.
- **Coverage semantics**: the sources are found on disk under `root` (top-level bolt type files, all skill files, `.claude/agents/aidlc-*.md`); `missing` is a mapped key absent from the catalogue, `orphans` is a catalogue key that no found source maps to, `unmapped` is a found source without a table entry. Results are sorted; the report is empty when all three are empty.

## Deviations

None.

## Conflicts Raised

None.

## Green Gate

- Last green report: not produced by this stage; the orchestrator runs the gate.
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

`orca_agent` is a key of the client descriptor schema defined by design 2.2 and appears in the YAML for that reason.

## Round 1 fixes

Files changed: `integrations/specsmd/src/models/catalog/definition.ts`.

- The frontmatter block is parsed with `parseDocument` of the `yaml` package (core schema); trailing comments and quoted values are handled by the parser. A frontmatter with YAML errors yields no model.
- A leading U+FEFF before the opening `---` is accepted by the frontmatter pattern.
- The `model` value is used only when it is a string, is not `inherit`, does not start with `-` and matches `MODEL_ID_PATTERN`; otherwise the result is null.
- A failure to read an existing definition path (for example a directory in place of the file) is rethrown as `ModelConfigError` naming the file, exit code 5, with the original error as cause.
- No new dependency; no other file touched.
