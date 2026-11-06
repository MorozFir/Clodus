---
stage: plan
bolt: integration-suite-discover-stability-6d7e2dab
created: 2026-11-06T20:35:00Z
---

# Plan - integration-suite

## Objective

Make `aidlc-models discover` and its property test in `discover.test.ts` deterministic: the reserved candidate ids `__proto__`, `constructor` and `prototype` get one defined outcome, ids stored in the client catalogue never change an object prototype when read back, and the file passes 20 consecutive runs. Covers story `discover-reserved-ids` (FR-20).

## Criteria

### discover-reserved-ids

- `discover-reserved-ids#AC-1`: **Given** the failing property run, **When** it is analysed, **Then** the counterexample is recorded in `vc-03-implementation-notes.md`
- `discover-reserved-ids#AC-2`: **Given** the candidate ids `__proto__`, `constructor` and `prototype`, **When** `aidlc-models discover` runs, **Then** each has one defined outcome, proved by example tests with fixed inputs
- `discover-reserved-ids#AC-3`: **Given** a stored id, **When** the client catalogue is read back, **Then** no object prototype changes
- `discover-reserved-ids#AC-4`: **Given** the file `discover.test.ts`, **When** it runs 20 times in a row, **Then** every run passes
- Edge cases: `none` in the story.

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); expected changes in `integrations/specsmd/src/models/discover/**` and `integrations/specsmd/src/models/cli/discover*.ts`
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`)
- `stub_files`: none; the change is made inside existing functions (candidate validation, catalogue write/read), no new interface is needed by the tests
- Public interfaces touched: `aidlc-models discover` (exit code 5 for a rejected candidate id, the envelope and the written `memory-bank/model-selection.yaml` / `.local.yaml`), the reader of the client catalogue section `clients.<client>.models` and `tiers`

Design decision (the story leaves it to the plan): the ids `__proto__`, `constructor` and `prototype` are REJECTED, with the same exit code 5 and a message naming the id as the other invalid ids (pattern failure, leading dash), and no file is written. Reason: they are never real model ids, and a rejected id cannot reach an object key. Where ids still become keys (`models` map, tier lists, readers of the stored catalogue) the code uses `Object.hasOwn` / null-prototype objects or `Map`, so the read-back guarantee of AC-3 does not rely on the rejection alone.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `discover-reserved-ids#AC-1` | manual | The counterexample is a documentation item of `vc-03-implementation-notes.md`; checked at CP-C by reading the notes |
| `discover-reserved-ids#AC-2` | `integrations/specsmd/src/models/cli/discover.test.ts` :: one example test per id (`__proto__`, `constructor`, `prototype`) asserting exit 5 and an unchanged project and personal file; `integrations/specsmd/src/models/discover/candidates.test.ts` :: the same ids rejected at candidate parsing | Fixed inputs, no seed |
| `discover-reserved-ids#AC-3` | `integrations/specsmd/src/models/discover/*.test.ts` :: an id written by `discover` and read back through the catalogue reader leaves `Object.prototype` and the prototype of the read objects unchanged; also with a stored `__proto__` key present in an existing client file | Fixed inputs |
| `discover-reserved-ids#AC-4` | manual | Stability, not a behaviour test: shown by 20 consecutive runs of `discover.test.ts` (stability re-runs of the green gate and the run recorded in `vc-04-verification-report.md`); the property test is changed so that it excludes the reserved ids and covers them through examples |

## Properties

- `discover-reserved-ids#AC-2`: For any candidate id, `aidlc-models discover` SHALL exit 5 and leave both files unchanged exactly when the id fails the id pattern, starts with a dash, or is one of `__proto__`, `constructor`, `prototype`; otherwise it SHALL exit 0 and store the id (existing property test, extended with the reserved set).

## Security Surface

- Entry points: `--candidates` file (JSON/YAML), output of the client `list` command, `--client`
- Trust boundaries: candidate files and client command output are untrusted; the stored catalogue file is read back by later commands
- Sinks: object keys and tier lists built from ids (prototype pollution), YAML writes of `memory-bank/model-selection*.yaml`

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default kept)
- Justification: small bolt, one story with four criteria, change confined to candidate validation and key handling in `models/discover`; the default fix pass is enough.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; no prior decisions constrain this bolt. Standards: `memory-bank/standards/coding-standards.md` (bilingual comments, "Security and Enforcement").
