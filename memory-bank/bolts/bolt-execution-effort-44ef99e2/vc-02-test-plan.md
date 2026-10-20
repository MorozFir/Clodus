---
stage: test
bolt: bolt-execution-effort-44ef99e2
created: 2026-10-20T19:00:00Z
---

# Test Plan - bolt-execution

## Summary

Four new test files with 40 tests, one of them a property test, plus two amended existing tests (42 planned tests).
Tests are grouped by concern: resolution with the built-in catalogue (`resolve/effort-by-complexity.test.ts`), the
`aidlc-models resolve` and `aidlc-models doctor` commands on a root with a copy of the built-in catalogue
(`resolve/effort-by-complexity-cli.test.ts`), the catalogue key and `stageDefault`
(`catalog/effort-by-complexity.test.ts`) and the project rules key (`config/effort-by-complexity.test.ts`).
Resolution tests use the real catalogue `.specsmd/aidlc/model-catalog.yaml` through `loadBuiltinCatalogue` with a
discovered claude-code profile (fast/standard/deep -> haiku/sonnet/opus, effort map low..max), built by the new
helpers `claudeProfile`, `claudeProject`, `builtinCatalogue` and `builtinContext` in `resolve/test-helpers.ts`.
Project rules that carry the new key are parsed by `validateProjectRules` with the stage keys of the built-in
catalogue, so the tests exercise the loader and the resolver together. The precedence test adds one layer per step
with an effort different from the previous step and checks effort and provenance at each step. Every planned test
fails at red on an assertion (verified with the `vitest` JSON report: 42 failures, all `AssertionError`); the
property test asserts one sample of its domain before `fc.assert` so its failure is an assertion.
One criterion is manual: `bolt-worker-model-default#AC-3`.

## Tests

- `integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts` - ordinary stages x low/medium/high with the
  built-in catalogue (AC-1, property), stages high by nature and their project override (AC-2), stages declared low
  (AC-3), project `effort_by_complexity` and stage effort with provenance `project` / `catalogue` / `pin` (AC-4),
  full precedence chain and the `tier_effort` fallback for a catalogue without the map (AC-4, AC-6), nearest
  supported client effort for a profile without `high` / `max` / `low` (AC-5), pin effort (AC-6),
  `construction.worker` default and its project override (worker AC-1, AC-2).
- `integrations/specsmd/src/models/resolve/effort-by-complexity-cli.test.ts` - `aidlc-models resolve --stage <stage>
  --bolt <id> --json` for bolts of complexity low, medium and high (AC-1, worker AC-1), project file with
  `effort_by_complexity` and `stages.construction.worker` (AC-4, worker AC-2), `aidlc-models doctor` effort equal to
  resolve with and without discovered models, including the deciding layer token `effort:catalogue` (AC-1).
- `integrations/specsmd/src/models/catalog/effort-by-complexity.test.ts` - built-in `effort_by_complexity`,
  `tier_effort` kept, `construction.worker` entry, `validateCatalogue` accepts the map and rejects an unknown level, a
  value outside the effort scale, a missing level, a non-mapping value and forbidden keys; `stageDefault` and the
  definition fallback follow the map, `tier_effort` without it (AC-1, AC-4, worker AC-1).
- `integrations/specsmd/src/models/config/effort-by-complexity.test.ts` - `validateProjectRules` and
  `loadProjectRules` accept a full and a partial `effort_by_complexity`, leave it unset when absent, reject an unknown
  level, a non-effort value, a non-mapping value and forbidden keys; the JSON schema `models-project.schema.json`
  declares the key with the three levels (AC-4).

## Amended existing tests

- `integrations/specsmd/src/models/catalog/definition.test.ts::definition fallback > verify roles resolve to their
  definition model at medium` - expected effort at complexity medium of `verify.test-author`,
  `verify.functional-verifier` and `verify.edge-case-auditor` changed from `high` (previously `tier_effort` of tier
  deep) to `medium` (catalogue `effort_by_complexity.medium`); models and tiers unchanged.
- `integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > built-in catalogue validates` -
  the expected stage keys of the built-in catalogue are `ALL_KEYS` plus `construction.worker`; `ALL_KEYS` itself is
  unchanged, so the coverage tests that use it are not affected.
- `integrations/specsmd/src/models/resolve/test-helpers.ts` - helpers added only (`CLAUDE_MODELS`, `CLAUDE_EFFORT`,
  `claudeProfile`, `claudeProject`, `builtinCatalogue`, `builtinContext`); existing helpers unchanged.
- `integrations/specsmd/src/models/delegate/command.test.ts::delegate > omits --effort when the effort maps to null`
  renamed to `delegate > uses the nearest supported effort when the effort is not in the map` (conflict
  `c-3ca66a94bdc6`, resolved as test-wrong, ref `effort-by-complexity#AC-5`). Input unchanged: `--client client-c`
  (effort map `{ low: l, medium: m }`) and stage `verify.security-verifier` (effort `high`). Expected
  `client_effort` changed from `null` to `m`, and the expected argv now holds `--effort m` between `--model vendor-d1`
  and `--spec`, the same position as in `delegate > dry run prints the orca array`. The case of a null client effort
  (no `--effort` in the argv) stays covered by
  `integrations/specsmd/src/models/delegate/orca.test.ts::orcaLaunchArgs > omits --effort when the effort maps to null` and the
  null `client_effort` of a client without project effort rules by
  `integrations/specsmd/src/models/resolve/resolve.test.ts::stage resolution > verify role without discovery resolves to its definition`,
  so no new test was added; `delegate/test-helpers.ts` is unchanged.

The `tier_effort` fixtures in `testdata` and the placeholder catalogues of the existing tests stay valid: they have
no `effort_by_complexity`, so `tier_effort` remains their fallback.

## Stubs

- `integrations/specsmd/src/models/catalog/types.ts` - `Catalogue.effort_by_complexity?: Readonly<Record<Complexity,
  Effort>>` (type field only).
- `integrations/specsmd/src/models/config/types.ts` - `ProjectRules.effort_by_complexity?:
  Readonly<Partial<Record<Complexity, Effort>>>` (type field only).
- `integrations/specsmd/src/models/resolve/types.ts` - unchanged: `EffortSource` already holds `catalogue`,
  `project`, `pin`, `personal-tier` and `tier_effort`.

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "effort-by-complexity#AC-1":
    tests:
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::effort by complexity of ordinary stages > the built-in catalogue maps low and medium complexity to medium and high to high"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::effort by complexity of ordinary stages > ordinary stages resolve to medium for low and medium complexity and to high for high complexity"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::effort by complexity of ordinary stages > every stage without a declared effort follows the catalogue map at each complexity"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::effort by complexity of ordinary stages > for any ordinary stage and complexity the catalogue effort follows the complexity (property)"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity-cli.test.ts::resolve command with the built-in catalogue > resolve json follows the bolt complexity for ordinary stages and keeps the worker on sonnet medium"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity-cli.test.ts::doctor command with the built-in catalogue > doctor reports the same effort as resolve with and without discovered models"
      - "integrations/specsmd/src/models/catalog/effort-by-complexity.test.ts::catalogue effort by complexity > the built-in catalogue declares effort by complexity and keeps tier_effort as the fallback"
      - "integrations/specsmd/src/models/catalog/effort-by-complexity.test.ts::catalogue effort by complexity > catalogue validation accepts an effort by complexity map"
      - "integrations/specsmd/src/models/catalog/effort-by-complexity.test.ts::catalogue effort by complexity > catalogue validation rejects an unknown complexity in effort by complexity"
      - "integrations/specsmd/src/models/catalog/effort-by-complexity.test.ts::catalogue effort by complexity > catalogue validation rejects a value outside the effort scale"
      - "integrations/specsmd/src/models/catalog/effort-by-complexity.test.ts::catalogue effort by complexity > catalogue validation rejects a map without every complexity"
      - "integrations/specsmd/src/models/catalog/effort-by-complexity.test.ts::catalogue effort by complexity > catalogue validation rejects effort by complexity that is not a mapping"
      - "integrations/specsmd/src/models/catalog/effort-by-complexity.test.ts::catalogue effort by complexity > forbidden keys inside the catalogue effort by complexity are reported and the key itself is known"
      - "integrations/specsmd/src/models/catalog/effort-by-complexity.test.ts::stage defaults with effort by complexity > stageDefault follows the effort by complexity map for stages without a declared effort"
      - "integrations/specsmd/src/models/catalog/effort-by-complexity.test.ts::stage defaults with effort by complexity > definition fallback takes the effort by complexity of the catalogue"
      - "integrations/specsmd/src/models/catalog/definition.test.ts::definition fallback > verify roles resolve to their definition model at medium"
  "effort-by-complexity#AC-2":
    tests:
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::stages with a declared effort > stages high by nature resolve to high at every complexity while ordinary stages follow it"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::stages with a declared effort > a project stage rule overrides a stage high by nature and the project map does not"
  "effort-by-complexity#AC-3":
    tests:
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::stages with a declared effort > stages declared low keep their declared effort at every complexity"
  "effort-by-complexity#AC-4":
    tests:
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::project effort rules > project effort by complexity wins over the catalogue map and names provenance project"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::project effort rules > a partial project map overrides only its levels"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::project effort rules > a project stage effort wins over the project map and the catalogue"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::project effort rules > resolve names the effort provenance as catalogue, project or pin"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::effort precedence > effort precedence runs from personal stage to the catalogue map"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::effort precedence > tier_effort applies only when the catalogue has no effort by complexity map"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity-cli.test.ts::resolve command with the built-in catalogue > resolve json reports the project effort by complexity of the project file"
      - "integrations/specsmd/src/models/catalog/effort-by-complexity.test.ts::stage defaults with effort by complexity > stageDefault uses tier_effort for a catalogue without effort by complexity"
      - "integrations/specsmd/src/models/config/effort-by-complexity.test.ts::project effort by complexity > project rules accept a full effort by complexity map"
      - "integrations/specsmd/src/models/config/effort-by-complexity.test.ts::project effort by complexity > project rules accept a partial effort by complexity map and leave an absent one unset"
      - "integrations/specsmd/src/models/config/effort-by-complexity.test.ts::project effort by complexity > project rules load effort by complexity from the file"
      - "integrations/specsmd/src/models/config/effort-by-complexity.test.ts::project effort by complexity > an unknown complexity in effort by complexity names the file, the key path and the levels"
      - "integrations/specsmd/src/models/config/effort-by-complexity.test.ts::project effort by complexity > a value outside the effort scale names the key path and the allowed efforts"
      - "integrations/specsmd/src/models/config/effort-by-complexity.test.ts::project effort by complexity > effort by complexity that is not a mapping is rejected"
      - "integrations/specsmd/src/models/config/effort-by-complexity.test.ts::project effort by complexity > forbidden keys inside effort by complexity stay rejected while the plain map loads"
      - "integrations/specsmd/src/models/config/effort-by-complexity.test.ts::project effort by complexity > the project rules schema declares effort by complexity with the three levels"
  "effort-by-complexity#AC-5":
    tests:
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::nearest supported client effort > an effort the client does not support uses the nearest supported value and reports it"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::nearest supported client effort > a supported effort is used as is without an effort note"
  "effort-by-complexity#AC-6":
    tests:
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::bolt pin effort > a bolt pin effort wins over project rules and catalogue defaults"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::bolt pin effort > a pin limited to listed stages leaves the other stages on the catalogue map"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::project effort rules > resolve names the effort provenance as catalogue, project or pin"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::effort precedence > effort precedence runs from personal stage to the catalogue map"
  "bolt-worker-model-default#AC-1":
    tests:
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::whole-bolt worker default > the worker resolves to the standard tier with medium effort at every complexity"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity-cli.test.ts::resolve command with the built-in catalogue > resolve json follows the bolt complexity for ordinary stages and keeps the worker on sonnet medium"
      - "integrations/specsmd/src/models/catalog/effort-by-complexity.test.ts::catalogue effort by complexity > the built-in catalogue declares effort by complexity and keeps tier_effort as the fallback"
      - "integrations/specsmd/src/models/catalog/catalogue.test.ts::built-in catalogue > built-in catalogue validates"
  "bolt-worker-model-default#AC-2":
    tests:
      - "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::whole-bolt worker default > a project stage rule for the worker wins over the catalogue default"
      - "integrations/specsmd/src/models/resolve/effort-by-complexity-cli.test.ts::resolve command with the built-in catalogue > resolve json reports the project effort by complexity of the project file"
  "bolt-worker-model-default#AC-3": { manual: "The orca launch argv of aidlc-run start is built by bolt-execution-runner-44ef99e2, which is not integrated in this bolt; after its integration check at CP-C that aidlc-run start <bolt> --backend orca passes the model and effort that aidlc-models resolve --stage construction.worker returns (sonnet / medium with the built-in catalogue)." }
properties:
  - { ref: "effort-by-complexity#AC-1", test: "integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::effort by complexity of ordinary stages > for any ordinary stage and complexity the catalogue effort follows the complexity (property)" }
extensions: {}
```

## Properties

- `effort-by-complexity#AC-1`: For any ordinary stage and any complexity level, the catalogue effort SHALL be `medium`
  for `low` and `medium` and `high` for `high`, with provenance `catalogue` -
  `integrations/specsmd/src/models/resolve/effort-by-complexity.test.ts::effort by complexity of ordinary stages > for any ordinary stage and complexity the catalogue effort follows the complexity (property)`;
  generator: `fc.constantFrom` over the ten ordinary stage keys (`construction.simple.{plan,implement,test}`,
  `construction.ddd.{implement,test}`, `construction.tdd.plan`, `verify.{test-author,implementer,functional-verifier,
  edge-case-auditor}`) x `fc.constantFrom` over `low`, `medium`, `high`, resolved with the built-in catalogue and a
  discovered claude-code profile.

## Manual Criteria

- `bolt-worker-model-default#AC-3`: the launch argv of `aidlc-run start <bolt> --backend orca` belongs to
  bolt-execution-runner-44ef99e2 and is not part of this bolt; checked at CP-C after that bolt integrates, by
  comparing the launch argv with `aidlc-models resolve --stage construction.worker --bolt <id> --json`.

## Notes for the implementation

- AC-5 is tested on the client effort map of the profile (`clients.<client>.effort`): the resolved `effort` and
  `client_effort` are the nearest supported level, and a note names the word `effort`, the requested level and the
  used level. Cases with a tie in distance are not asserted. The per-model effort lists
  (`clients.<client>.models.<id>.effort`) are not covered by these tests.
- The real catalogue must contain `construction.worker: { tier: standard, effort: medium }`; its coverage exemption is
  part of the implementation and is not tested here.

## Extensions

None yet.
