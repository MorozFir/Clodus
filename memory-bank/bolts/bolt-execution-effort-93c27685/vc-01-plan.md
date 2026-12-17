---
stage: plan
bolt: bolt-execution-effort-93c27685
created: 2026-11-02T01:30:00Z
---

# Plan - bolt-execution

## Objective

Decide effort support from the effort levels of the resolved model (`clients.<client>.models.<id>.effort`) instead of
the client-wide effort map, show the replacement note on doctor error rows, and make the orphan exemption check detect
stale entries. Story covered: `effort-per-model` (FR-7). Findings f-b593735701bd, f-b618f51a0048 and f-d26d01b64b6f are
settled by the settlement rule (see "Finding Settlement").

## Criteria

### effort-per-model

- `effort-per-model#AC-1`: **Given** an effort unsupported by the resolved model, **When** `aidlc-models resolve` runs, **Then** the nearest supported effort of that model is used with a note
- `effort-per-model#AC-2`: **Given** an error row, **When** shown, **Then** the replacement note is visible
- `effort-per-model#AC-3`: **Given** the orphan exemption check, **When** it runs, **Then** it is not stale (f-b593735701bd, f-b618f51a0048, f-d26d01b64b6f settled)
- Edge cases: `none` (the story lists none)

Derived edge cases, recorded as planned tests (not story criteria):

- a resolved model without a per-model effort list keeps the client-wide map behaviour;
- an empty per-model list is treated as "no list" (client map applies);
- equal distance between two supported efforts: higher wins unless `on_unavailable: nearest-lower`.

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); expected changes in
  `src/models/config/profiles.ts`, `src/models/resolve/resolve.ts`, `src/models/cli/doctor.ts`,
  `src/models/catalog/coverage.ts`, `src/models/catalog/types.ts`
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `test-helpers.*`, `test/**`,
  `vitest.config.*`)
- `stub_files`: none; tests exercise `resolveStage`, `aidlc-models resolve`/`doctor` and `checkCoverage` through
  existing exports, and vitest does not typecheck, so the red failures are assertion failures
- Public interfaces touched: `resolveStage` (assignment `effort`, `client_effort`, `notes`), `aidlc-models resolve`
  output, `aidlc-models doctor` rows (`notes`, table flags cell), `checkCoverage` (option `exempt`, result field
  `staleExemptions`), `formatCoverage`

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `effort-per-model#AC-1` | `resolve/effort-per-model.test.ts` :: effort not in the per-model list is replaced by the nearest effort of that model with a note; effort in the client map but not in the model list is replaced; model without list keeps client map; empty list falls back to client map; tie follows `on_unavailable`; `client_effort` is mapped for the replacement | `cli/effort-per-model-cli.test.ts` covers `aidlc-models resolve` output note |
| `effort-per-model#AC-2` | `cli/effort-per-model-cli.test.ts` :: doctor error row of an undiscovered/failed stage shows the replacement note in the table and in `notes` of the JSON row | f-b618f51a0048 |
| `effort-per-model#AC-3` | `catalog/orphan-exemption.test.ts` :: stale exemption (key absent from the catalogue or mapped by a source) is reported by `checkCoverage` and `formatCoverage`; live exemption is not stale; `ORPHAN_EXEMPT_KEYS` holds no stale entry | f-d26d01b64b6f |

## Properties

- `effort-per-model#AC-1`: For any effort and any non-empty per-model effort list, the resolved effort SHALL belong to
  the list and no list member SHALL be strictly nearer on the effort scale.

## Security Surface

- Entry points: `aidlc-models resolve`, `aidlc-models doctor` read `memory-bank/model-config.yaml` layers
  (already validated by the config loader; `models.<id>.effort` entries are checked against the effort enum).
- Trust boundaries: configuration files are repository data; no new input channel.
- Sinks: stdout notes and table cells (text only); no file writes, no shell execution.
- Not applicable beyond the above: no new parsing, no new process spawn.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default kept)
- Justification: three criteria, three files of logic, no trust boundary change; complexity score 6 (low).

## Loop Overrides

none

## Finding Settlement

| Finding | State | Basis |
|---------|-------|-------|
| f-b593735701bd | fixed | per-model effort lists honoured; repro tests in `resolve/effort-per-model.test.ts` |
| f-b618f51a0048 | fixed | doctor fallback rows report the note; repro in `cli/effort-per-model-cli.test.ts` |
| f-d26d01b64b6f | already closed | `ORPHAN_EXEMPT_KEYS` is `[]` since commit e88a069f; the stale-exemption report and `catalog/orphan-exemption.test.ts` keep it from going stale again |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; none.
