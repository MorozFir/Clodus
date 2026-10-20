---
stage: plan
bolt: bolt-execution-effort-44ef99e2
created: 2026-10-20T18:30:00Z
---

# Plan - bolt-execution

## Objective

Rank the reasoning effort of every delegated stage and role by task complexity (`medium` for ordinary work, `high`
only for high complexity and for stages high by nature), make it configurable per complexity, per stage and per bolt,
and fix the default of the whole-bolt worker `construction.worker` to the standard tier with effort `medium`.
Stories: `effort-by-complexity`, `bolt-worker-model-default` (FR-17).

## Criteria

### effort-by-complexity

- `effort-by-complexity#AC-1`: **Given** the built-in catalogue, **When** `aidlc-models resolve --stage <stage> --bolt <id> --json` runs for an ordinary stage (plan, implement, test, test-author, implementer, functional/edge-case verifier) of a bolt with complexity `low` or `medium`, **Then** the effort is `medium`; for complexity `high` it is `high`
- `effort-by-complexity#AC-2`: **Given** stages declared high by nature (`verify.security-verifier`, `verify.finding-refuter`, `construction.spike.explore`, `inception.requirements`), **When** they resolve, **Then** the effort is `high` for every complexity unless a project rule overrides it
- `effort-by-complexity#AC-3`: **Given** stages declared low (`construction.tdd.report`, `master.route`, `operations.build`, `operations.monitor`), **When** they resolve, **Then** their declared effort is kept
- `effort-by-complexity#AC-4`: **Given** `memory-bank/model-selection.yaml` with `effort_by_complexity: { low: low, medium: medium, high: high }` or a stage override `stages.<key>.effort`, **When** resolve runs, **Then** the project rule wins over the catalogue default and the result names its provenance (`effort: project` / `catalogue` / `pin`)
- `effort-by-complexity#AC-5`: **Given** an effort value the client does not support for the model, **When** resolve runs, **Then** the nearest supported value is used and reported, as for tiers today
- `effort-by-complexity#AC-6`: **Given** a bolt pin with `effort`, **When** resolve runs for that bolt, **Then** the pin wins
- Edge cases: `none`

### bolt-worker-model-default

- `bolt-worker-model-default#AC-1`: **Given** the built-in catalogue, **When** `aidlc-models resolve --stage construction.worker --bolt <id>` runs for bolts of complexity low, medium and high, **Then** each resolves to the standard tier (`sonnet` for claude-code) with effort `medium`
- `bolt-worker-model-default#AC-2`: **Given** a project rule `stages.construction.worker: { tier: deep, effort: high }`, **When** resolve runs, **Then** the project rule wins
- `bolt-worker-model-default#AC-3`: **Given** `aidlc-run start <bolt> --backend orca`, **When** the launch argv is built, **Then** it uses the model and effort resolved for `construction.worker` (verified after bolt-execution-runner-44ef99e2 integrates; manual check at CP-C if the runner is not yet integrated)
- Edge cases: `none`

## Design

- Catalogue: new top-level key `effort_by_complexity: { low: medium, medium: medium, high: high }`. `tier_effort`
  stays as the last fallback, used only when a catalogue has no `effort_by_complexity` (older and fixture catalogues).
  Ordinary stage entries declare no `effort`; entries with a declared `effort` keep it (high by nature or low).
- Project rules: new optional top-level key `effort_by_complexity` (any subset of low/medium/high, values efforts).
- Effort precedence per stage, first match wins: personal stage `effort` > pin `effort` > project `stages.<key>.effort`
  > catalogue `stages.<key>.effort` > personal tier effort > project `effort_by_complexity[level]` (provenance
  `project`) > catalogue `effort_by_complexity[level]` (provenance `catalogue`) > `tier_effort` (provenance
  `tier_effort`).
- `construction.worker`: catalogue entry `{ tier: standard, effort: medium }` (declared effort, so it is complexity
  independent); a project stage rule overrides it through the existing layer merge.

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts`
- `test_globs`: profile defaults
- `stub_files`: `integrations/specsmd/src/models/{catalog,config,resolve}/types.ts` (type fields only)
- Public interfaces touched: `.specsmd/aidlc/model-catalog.yaml` (`effort_by_complexity`, `construction.worker`),
  `memory-bank/model-selection.yaml` (`effort_by_complexity`), `Catalogue`, `ProjectRules`, `resolveStage`,
  `validateCatalogue`, `validateProjectRules`, `stageDefault`, `aidlc-models resolve` output (`provenance.effort`).

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `effort-by-complexity#AC-1` | `resolve/effort-by-complexity.test.ts` (built-in catalogue, ordinary stages x low/medium/high) | |
| `effort-by-complexity#AC-2` | same file (high-by-nature stages x 3 complexities, project override) | |
| `effort-by-complexity#AC-3` | same file (low stages keep declared effort) | |
| `effort-by-complexity#AC-4` | same file + `config/effort-by-complexity.test.ts` (validation of the new key) | |
| `effort-by-complexity#AC-5` | same file (profile without `high`) | |
| `effort-by-complexity#AC-6` | same file (pin effort) | |
| `bolt-worker-model-default#AC-1` | same file (low/medium/high) | needs `construction.worker` in the catalogue |
| `bolt-worker-model-default#AC-2` | same file | |
| `bolt-worker-model-default#AC-3` | manual | the launcher belongs to bolt-execution-runner-44ef99e2; checked at CP-C after its integration |

## Properties

- `effort-by-complexity#AC-1`: For any ordinary stage and any complexity level, the catalogue effort SHALL be `medium`
  for `low` and `medium` and `high` for `high`.

## Security Surface

- Entry points: `memory-bank/model-selection.yaml` and the catalogue (YAML files read by the loaders).
- Trust boundaries: file content to validators; `scanForbiddenKeys` and `rejectUnknown` stay in force for the new key.
- Sinks: none (pure resolution, values are enum-checked).

## Loop budget

`max_rounds: 3`, `max_extra_rounds: 1` (project defaults kept): small, pure-function change with 9 criteria.

## Loop Overrides

none

## Prior Decisions

none (no `memory-bank/standards/decision-index.md` entry applies)
