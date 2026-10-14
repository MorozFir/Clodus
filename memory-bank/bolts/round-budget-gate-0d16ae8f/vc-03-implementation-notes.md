---
stage: implement
bolt: round-budget-gate-0d16ae8f
created: 2026-10-11T14:50:00Z
---

# Implementation Notes - round-budget

## Summary

`aidlc-gate budget` raises `max_rounds` and `max_extra_rounds` of a running bolt and records each change in the new
optional state key `budget_history`. `aidlc-gate resume --extra-round --fix <ids>` validates open finding ids, counts the
extra round and stores the selection in the new optional key `selected_for_fix`; `decide` then treats the selected
findings as work. `status` and `report` expose the limits, the history and the selection. The tests of `resume --fix` and
of the Bash rule pass; the budget tests are a valid test file.

## Files Changed

- [x] `integrations/specsmd/src/gate/loop/commands-budget.ts` - `runBudget`: argument checks (at least one positive integer, non-blank reason and approver), refusal in phases complete and aborted, new limits written to the config snapshot, history entry and `budget-raised` event.
- [x] `integrations/specsmd/src/gate/loop/commands-gates.ts` - `applyFindingTests` takes the stored selection (`selected_for_fix`, flattened finding ids, passed from `runRed`) and builds the required-repro set with `workSets(ledger, selected)`, as `decide` does, so selected open findings need a repro test in the red gate findings mode.
- [x] `integrations/specsmd/src/gate/loop/commands-control.ts` - `resume --fix`: requires `--extra-round`, parses a trimmed and deduplicated list, checks every id is an OPEN finding before any counter changes, appends the budget hint to the "no extra round left" message only with `--fix`, stores the selection with `round = state.round + 1`.
- [x] `integrations/specsmd/src/gate/loop/gate-cli.ts` - registers `budget` and the `--fix` option of `resume`.
- [x] `integrations/specsmd/src/gate/loop/decide.ts` - `workSets` takes the selected ids; selected OPEN, introduced, non-advisory findings that are unverified or confirmed without being load-bearing become repro-required; `buildDecideInput` passes the stored selections.
- [x] `integrations/specsmd/src/gate/loop/state.ts` - validation of the two optional keys, `readLoopState` fills both with `[]` when absent, `limitsOf` (effective limits).
- [x] `integrations/specsmd/src/gate/loop/types.ts` - `BudgetChange`, `FixSelection`, optional `LoopState` keys.
- [x] `integrations/specsmd/src/gate/loop/commands-lifecycle.ts` - `status` result fields `limits`, `budget_history`, `selected_for_fix`, text lines about limits and the history; work sets include the selection.
- [x] `integrations/specsmd/src/gate/loop/report.ts` - `limits`, `budget_history`, `selected_for_fix` in the report document.
- [x] `integrations/specsmd/src/schema/loop-state.schema.json` - optional keys and their definitions.
- [x] `integrations/specsmd/src/hook/bash-rules.ts` - `budget` added to the human-only commands.

## Decisions

- **Selection bypasses the severity floor**: a selected unverified finding is repro-required for any severity, because the human chose it explicitly; findings with origin `predates_change`, advisory ones and not-reproduced ones stay outside the work set (plan interpretation 6).
- **Optional types**: `budget_history` and `selected_for_fix` are optional in `LoopState`, so existing constructors of states stay valid; `readLoopState` always returns arrays.
- **`limitsOf` in `state.ts`**: shared by `status`, `report` and `budget` without an import between command modules.

## Deviations

None from the plan. The schema file was edited by hand and not run through prettier, to keep the diff additive.

## Conflicts Raised

None filed. Defects found in locked or existing tests are listed under Developer Notes.

## Green Gate

- Last green report: not run by this phase
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

- `src/gate/loop/commands-budget.test.ts` is a valid test file (the earlier note that it held a JSON list of test names is obsolete); it covers raise-loop-budget AC-1..4 and AC-6.
- Existing tests that fail because of the planned behavior and need an amendment: `state.test.ts` (round trip now returns the two empty arrays), `report.test.ts` golden file (new report fields), `gate-cli.test.ts` (command list contains `budget`). `hook/git-hook-wrappers.test.ts` fails on file mode 0o775 and is unrelated.

## Fix round: finding f-879cd561a67e (resume --fix selection)

- `integrations/specsmd/src/gate/loop/decide.ts`: added exported `notWorkReason(ledger, finding)`. It reuses `workSets` with the finding selected and returns null when the finding is load-bearing or repro-required; otherwise it returns the reason (predates the change, advisory, needs decision, or the verification status).
- `integrations/specsmd/src/gate/loop/commands-control.ts`: the `--fix` validation loop in `runResume` throws a `UsageError` naming the finding id and the reason when `notWorkReason` is not null. State is left unchanged.
- No dependencies added. Locked tests: `commands-resume-selection.test.ts` (3 tests) pass.
