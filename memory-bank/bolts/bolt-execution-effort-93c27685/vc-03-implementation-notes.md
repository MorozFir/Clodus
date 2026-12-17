---
stage: implement
bolt: bolt-execution-effort-93c27685
created: 2026-11-02T22:55:00Z
---

# Implementation Notes - bolt-execution

Describe what changed and why, without code: no snippets, signatures or line-by-line explanations. The functional
verifier compares these notes with the diff after its own tracing, so state facts that can be checked.

## Summary

Effort support of a stage is now decided by the per-model effort list of the resolved model
(`clients.<client>.models.<id>.effort` in the project layer) when that list is non-empty, and by the client-wide
effort map otherwise. The nearest-effort rule is one shared function over an explicit list of supported efforts, used
for both the client map and the model list. The doctor layer row and the doctor error rows carry the client replacement
note, and the coverage check reports orphan exemptions that are stale. The locked tests in
`resolve/effort-per-model.test.ts`, `cli/effort-per-model-cli.test.ts`, `catalog/orphan-exemption.test.ts` and
`catalog/coverage.test.ts` pass, together with the existing doctor, resolve, config and catalogue tests of the models
directories.

## Files Changed

- [x] `integrations/specsmd/src/models/config/profiles.ts` - the nearest-effort rule is split out as a function over an explicit list of supported efforts; the client-map function now derives its list from the map and delegates to it
- [x] `integrations/specsmd/src/models/resolve/resolve.ts` - the assignment build reads the non-empty per-model effort list of the resolved model and falls back to the client map; exports the shared replacement-note helper; the replacement note names the model or the client
- [x] `integrations/specsmd/src/models/cli/doctor.ts` - the layer row returns the client replacement note; error rows carry it in their notes; the table flags cell shows effort replacement notes
- [x] `integrations/specsmd/src/models/catalog/coverage.ts` - the coverage check takes the `exempt` option (default: the shipped exemption list), returns the sorted stale exemptions, and the report lists them as `stale orphan exemption: <key>`
- [x] `integrations/specsmd/src/models/catalog/types.ts` - `CoverageResult` gains the required field `staleExemptions`
- [x] `memory-bank/bolts/bolt-execution-effort-93c27685/vc-03-implementation-notes.md` - this document (new)

## Decisions

- **Per-model list replaces the client map for support decisions**: when the resolved model has a non-empty list in the project layer, only that list decides which efforts are supported; the client map still provides `client_effort` for the chosen effort. Consequence: `client_effort` is `null` when the replacement effort has no entry in the client map; the story does not cover that case and no code path invents a value for it.
- **Empty list is no list**: an empty per-model list is treated as absent, so the client map applies (as the derived edge case of the plan requires).
- **Lookup is by the model of the assignment**: the list is read for the model the assignment ends up with, on all three paths (explicit model, discovered profile, definition fallback). The personal layer does not carry per-model lists.
- **Ties**: equal distance takes the higher effort unless the project sets `on_unavailable: nearest-lower`, identical to the client-map rule.
- **Doctor layer row uses the client map only**: the layer row is computed before any model is chosen, so no per-model list can apply; its note therefore says `not supported by client <id>`.
- **Table flags cell**: the table shows the effort replacement notes of every row, not only of error rows. Successful rows whose effort was replaced by the model list or the client map now show the note in the table, as they already do in the JSON notes. Rows without a replacement are unchanged.
- **Shared note text**: one helper builds the replacement note for both the resolver and the doctor, so the wording is defined once.
- **Stale exemptions**: an exempt key is stale when it is absent from the catalogue or when a source maps to it; the list is deduplicated and sorted. The shipped exemption list is unchanged (it is empty), so the default check reports nothing.
- **No production caller of the coverage check exists**: a search of `integrations/specsmd/src` found no caller of `checkCoverage` or `formatCoverage` outside the coverage module and the tests, so only the type and the module needed changes.

## Deviations

- The plan says the table flags cell shows the replacement note for error rows. The implementation shows it for every row that carries an effort replacement note (see the decision on the table flags cell above). This is wider than the plan and is the only behaviour beyond the literal plan.
- `npm run format:check` was not run. The command is outside the bolt's permission profile and was refused; it was not retried or replaced by another command. Formatting of the changed lines was checked by hand against the project's prettier layout (line width, trailing commas, ternary and chain breaks); the coordinator should run the format check.
- The checks were run through the workspace form of the package scripts from the repository root, because the shell working directory does not persist between calls. The commands are `npm run typecheck -w integrations/specsmd` and `npm run lint -w integrations/specsmd`; both passed with no output errors or warnings.

## Conflicts Raised

None. The amendment of `catalog/coverage.test.ts` (conflict `c-867d2e860a4c`, resolved as a test error) is recorded in the test plan; this bolt did not raise a conflict.

## Green Gate

- Last green report: not produced by the implementer; the green gate is run by the orchestrator and `aidlc-gate` was not run here.
- Attempts in this round: not applicable to the implementer.
- Test results of this attempt (vitest, run in `integrations/specsmd`): `src/models/resolve/effort-per-model.test.ts`, `src/models/cli/effort-per-model-cli.test.ts`, `src/models/catalog/orphan-exemption.test.ts`, `src/models/catalog/coverage.test.ts` - 23 of 23 pass. Related regression runs: `src/models/cli/doctor.test.ts`, `src/models/cli/resolve.test.ts` and `src/models/resolve/` - 138 of 138 pass; `src/models/config/` and `src/models/catalog/` - 153 of 153 pass.

## Dependencies Added

None.

## Settlement

- `f-b593735701bd` - fixed: per-model effort lists are honoured by the resolver (`resolve/effort-per-model.test.ts`).
- `f-b618f51a0048` - fixed: doctor error rows show the replacement note in their notes and in the table (`cli/effort-per-model-cli.test.ts`).
- `f-d26d01b64b6f` - already closed by commit e88a069f (the shipped exemption list is empty); the stale-exemption check and `catalog/orphan-exemption.test.ts` keep it from going stale again.

## Developer Notes

- The shipped exemption list is empty; any future entry that no longer matches a catalogue key, or that a source starts to map, is reported by the coverage check as stale.
- A per-model effort list in the project layer narrows the efforts the model accepts, while the client map keeps supplying the client-specific value. Keep the two in mind when a list is set for a model whose client map lacks some levels.
