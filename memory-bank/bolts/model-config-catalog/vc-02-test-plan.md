---
stage: test
bolt: model-config-catalog
created: 2026-10-14T17:00:00Z
---

# Test Plan - model-config

## Summary

30 tests in 5 new test files under `integrations/specsmd/src/models/catalog/`; 2 of them are property tests (fast-check); no manual criteria. Tests are written from the criteria of `vc-01-plan.md`
and design sections 2.2 and 3. They run against the real repository files (catalogue `.specsmd/aidlc/model-catalog.yaml`, `vendor/specsmd/UPSTREAM.yaml`, `.claude/agents/aidlc-*.md`, bolt types and skills);
the repository root is resolved by walking up from the test file to `vendor/specsmd/UPSTREAM.yaml`. Real model ids appear only as fixture data in tests and in `testdata/models/discovery-ids.yaml`.
Contract choices fixed by the stubs: `validateCatalogue`/`loadCatalogue` throw `ModelConfigError` (issue paths are dotted, for example `stages.construction.tdd.plan.by_complexity.high`);
`STAGE_MAPPING` is a flat table `source id -> key`, where a source id is `<path>#<stage name>` for a bolt type heading (name is the text after `Stage N: `, for example `...#ADR Analysis (Optional)`) and the
repository-relative path for a skill file or a role definition; `NON_STAGE_SKILLS` lists skill paths; `checkCoverage` returns sorted `missing`, `orphans`, `unmapped` (unmapped entries use the source ids);
`formatCoverage` returns an empty string for a clean result and otherwise names every entry; `readDefinitionModel` takes a stage key (`verify.<role>`) and returns `null` for a missing file, a missing `model:` line or a
key that is not a plain role segment; `resolveFromDefinition` returns `{ stage, tier, effort, model, source: "definition" }`. The tests `catalogue is an overlay file and sync verify passes` and
`catalogue and sources contain no fixture discovery id` fail until the stage-3 files (`.specsmd/aidlc/model-catalog.yaml`, the overlay entry in `vendor/specsmd/UPSTREAM.yaml`) exist.

## Tests

- `integrations/specsmd/src/models/catalog/catalogue.test.ts` - catalogue validation, built-in content, loader errors, `catalogueStageKeys`, `stageDefault`; 2 property tests (built-in-stage-catalogue#AC-1, EC-1, EC-2)
- `integrations/specsmd/src/models/catalog/definition.test.ts` - definition fallback of the six `verify.*` roles (built-in-stage-catalogue#AC-2)
- `integrations/specsmd/src/models/catalog/overlay.test.ts` - overlay entry and `verify` of the sync tool (built-in-stage-catalogue#AC-3)
- `integrations/specsmd/src/models/catalog/no-model-ids.test.ts` - token scan of catalogue and sources for fixture discovery ids (built-in-stage-catalogue#AC-4)
- `integrations/specsmd/src/models/catalog/coverage.test.ts` - missing, orphan and unmapped entries, role frontmatter versus catalogue, optional stage (catalogue-coverage-check#AC-1..AC-3, EC-1)
- `integrations/specsmd/src/models/catalog/test-helpers.ts` - repository root, expected key list, fixture paths
- Fixtures: `integrations/specsmd/testdata/models/catalog/**` (valid and invalid catalogues, `tree-unmapped/` definition tree), `integrations/specsmd/testdata/models/discovery-ids.yaml`

## Stubs

- `integrations/specsmd/src/models/catalog/types.ts` - interfaces, `NotImplementedError` (sentinel), `notImplemented` helper
- `integrations/specsmd/src/models/catalog/catalogue.ts` - `CATALOGUE_SCHEMA`, `CATALOGUE_PATH` (final values), `STAGE_KEY_PATTERN` (placeholder), functions raise the sentinel
- `integrations/specsmd/src/models/catalog/definition.ts` - `ROLE_PREFIX` (final value), functions raise the sentinel
- `integrations/specsmd/src/models/catalog/coverage.ts` - empty `STAGE_MAPPING` and `NON_STAGE_SKILLS`, functions raise the sentinel

## Extensions

- `f-617bb7caaaf1` (epoch 2): frontmatter model is YAML (comment, quotes) - `integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-617bb7caaaf1 trailing yaml comment is not part of the model`, `integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-617bb7caaaf1 double quoted model value is read`, `integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-617bb7caaaf1 single quoted model value is read`
- `f-f64783aa2d90` (epoch 2): BOM before frontmatter - `integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-f64783aa2d90 byte order mark before the frontmatter is ignored`
- `f-a03fd44bed5a` (epoch 2): model inherit is no model - `integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-a03fd44bed5a inherit means no definition model`
- `f-ae4fcbd7bdec` (epoch 2): leading dash is not a model - `integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-ae4fcbd7bdec model value starting with a dash is not a model`
- `f-f40e0f8219e6` (epoch 2): unreadable definition path - `integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-f40e0f8219e6 unreadable definition path is a config error`
- `f-8023012700e7` (epoch 2): all role files match the catalogue (may already pass) - `integrations/specsmd/src/models/catalog/coverage-findings.test.ts::coverage findings > f-8023012700e7 every role definition file matches the catalogue at medium`

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "built-in-stage-catalogue#AC-1": { tests: ["integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > built-in catalogue validates", "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > built-in catalogue carries the design defaults", "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > entry without tier or by_complexity fails", "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > invalid client descriptor fails", "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > valid catalogue loads with descriptors and stages", "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > missing catalogue file is a config error", "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > wrong schema identifier fails", "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > all issues are reported together", "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > stage keys are exposed for the layer loaders", "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > stageDefault resolves tier, effort and interactive flag", "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > stage defaults stay on the scales for every key and complexity (property)"] }
  "built-in-stage-catalogue#AC-2": { tests: ["integrations/specsmd/src/models/catalog/definition.test.ts::definition fallback > verify roles resolve to their definition model at medium", "integrations/specsmd/src/models/catalog/definition.test.ts::definition fallback > role name maps to the verify stage key", "integrations/specsmd/src/models/catalog/definition.test.ts::definition fallback > definition model is read from the role frontmatter", "integrations/specsmd/src/models/catalog/definition.test.ts::definition fallback > missing role definition yields null", "integrations/specsmd/src/models/catalog/definition.test.ts::definition fallback > definition without a model line yields null", "integrations/specsmd/src/models/catalog/definition.test.ts::definition fallback > stage outside verify has no definition fallback", "integrations/specsmd/src/models/catalog/definition.test.ts::definition fallback > stage key cannot escape the definitions directory"] }
  "built-in-stage-catalogue#AC-3": { tests: ["integrations/specsmd/src/models/catalog/overlay.test.ts::catalogue overlay > catalogue is an overlay file and sync verify passes"] }
  "built-in-stage-catalogue#AC-4": { tests: ["integrations/specsmd/src/models/catalog/no-model-ids.test.ts::no hard-coded model ids > catalogue and sources contain no fixture discovery id"] }
  "built-in-stage-catalogue#EC-1": { tests: ["integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > stage key outside the phase.scope.stage form fails", "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > any string outside the key form fails naming the key (property)"] }
  "built-in-stage-catalogue#EC-2": { tests: ["integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > by_complexity without high fails"] }
  "catalogue-coverage-check#AC-1": { tests: ["integrations/specsmd/src/models/catalog/coverage.test.ts::catalogue coverage > every definition stage maps to a catalogue key", "integrations/specsmd/src/models/catalog/coverage.test.ts::catalogue coverage > missing key is listed", "integrations/specsmd/src/models/catalog/coverage.test.ts::catalogue coverage > definition without a mapping is listed as unmapped", "integrations/specsmd/src/models/catalog/coverage.test.ts::catalogue coverage > clean coverage formats to an empty report"] }
  "catalogue-coverage-check#AC-2": { tests: ["integrations/specsmd/src/models/catalog/coverage.test.ts::catalogue coverage > orphan key is listed"] }
  "catalogue-coverage-check#AC-3": { tests: ["integrations/specsmd/src/models/catalog/coverage.test.ts::catalogue coverage > role frontmatter equals the catalogue at medium"] }
  "catalogue-coverage-check#EC-1": { tests: ["integrations/specsmd/src/models/catalog/coverage.test.ts::catalogue coverage > optional ddd adr stage requires a key"] }
properties:
  - { ref: "built-in-stage-catalogue#EC-1", test: "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > any string outside the key form fails naming the key (property)" }
  - { ref: "built-in-stage-catalogue#AC-1", test: "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > stage defaults stay on the scales for every key and complexity (property)" }
extensions:
  "f-617bb7caaaf1": { tests: ["integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-617bb7caaaf1 trailing yaml comment is not part of the model", "integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-617bb7caaaf1 double quoted model value is read", "integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-617bb7caaaf1 single quoted model value is read"], epoch: 2 }
  "f-f64783aa2d90": { tests: ["integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-f64783aa2d90 byte order mark before the frontmatter is ignored"], epoch: 2 }
  "f-a03fd44bed5a": { tests: ["integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-a03fd44bed5a inherit means no definition model"], epoch: 2 }
  "f-ae4fcbd7bdec": { tests: ["integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-ae4fcbd7bdec model value starting with a dash is not a model"], epoch: 2 }
  "f-f40e0f8219e6": { tests: ["integrations/specsmd/src/models/catalog/definition-findings.test.ts::definition findings > f-f40e0f8219e6 unreadable definition path is a config error"], epoch: 2 }
  "f-8023012700e7": { tests: ["integrations/specsmd/src/models/catalog/coverage-findings.test.ts::coverage findings > f-8023012700e7 every role definition file matches the catalogue at medium"], epoch: 2 }
```
