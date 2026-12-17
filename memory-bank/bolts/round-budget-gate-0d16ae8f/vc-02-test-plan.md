---
stage: test
bolt: round-budget-gate-0d16ae8f
created: 2026-10-11T14:10:00Z
---

# Test Plan - round-budget

## Summary

Three test files, 19 tests (12 planned, 7 additional tests of the same criteria), no property tests, no manual
criteria. Tests run the gate CLI in process against a fixture bolt in a temporary repository (helpers of
`test-helpers.ts`) and assert exit codes, messages, state file content, ledger content and the `status` / `report`
JSON. Test names are static; tests that cover several phases or invalid inputs loop inside one test body. One stub was
created: the module of the new command, which is not registered in `gate-cli.ts`, so before the change `budget` is
an unknown command (exit 2) and `resume --fix` an unknown option.

## Tests

- `integrations/specsmd/src/gate/loop/commands-budget.test.ts` - `budget` in every phase except complete/aborted, history entry shape, event
  `budget-raised`, both limits at once, later `resume --extra-round` success, invalid inputs with unchanged state,
  `status` and `report` fields, old state without the new keys, validator and JSON schema (raise-loop-budget AC-1..4,
  AC-6).
- `integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts` - `resume --extra-round --fix` after a done decision and after a decide
  escalation, unknown/closed ids, `decide` with selected findings, budget hint, behaviour without `--fix`
  (fix-round-on-selected-findings AC-1..6).
- `integrations/specsmd/src/hook/bash-rules-budget.test.ts` - `aidlc-gate budget` denied for role runs and allowed in the main session
  (raise-loop-budget AC-5).

## Stubs

- `integrations/specsmd/src/gate/loop/commands-budget.ts` - `runBudget(cmd, clock)`; rejects with `NotImplementedError` (class defined in the file,
  message starts with the sentinel name).

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "raise-loop-budget#AC-1": { tests: ["integrations/specsmd/src/gate/loop/commands-budget.test.ts::raise-loop-budget AC-1", "integrations/specsmd/src/gate/loop/commands-budget.test.ts::raise-loop-budget AC-1 both limits may grow in one call"] }
  "raise-loop-budget#AC-2": { tests: ["integrations/specsmd/src/gate/loop/commands-budget.test.ts::raise-loop-budget AC-2"] }
  "raise-loop-budget#AC-3": { tests: ["integrations/specsmd/src/gate/loop/commands-budget.test.ts::raise-loop-budget AC-3"] }
  "raise-loop-budget#AC-4": { tests: ["integrations/specsmd/src/gate/loop/commands-budget.test.ts::raise-loop-budget AC-4", "integrations/specsmd/src/gate/loop/commands-budget.test.ts::raise-loop-budget AC-4 effective limit counts the extra rounds already used"] }
  "raise-loop-budget#AC-5": { tests: ["integrations/specsmd/src/hook/bash-rules-budget.test.ts::raise-loop-budget AC-5"] }
  "raise-loop-budget#AC-6": { tests: ["integrations/specsmd/src/gate/loop/commands-budget.test.ts::raise-loop-budget AC-6", "integrations/specsmd/src/gate/loop/commands-budget.test.ts::raise-loop-budget AC-6 validator and schema accept and check the optional keys"] }
  "fix-round-on-selected-findings#AC-1": { tests: ["integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts::fix-round-on-selected-findings AC-1", "integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts::fix-round-on-selected-findings AC-1 the list is trimmed and deduplicated"] }
  "fix-round-on-selected-findings#AC-2": { tests: ["integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts::fix-round-on-selected-findings AC-2"] }
  "fix-round-on-selected-findings#AC-3": { tests: ["integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts::fix-round-on-selected-findings AC-3", "integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts::fix-round-on-selected-findings AC-3 only the selected findings become work", "integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts::fix-round-on-selected-findings AC-3 a selected finding with a linked repro test is load-bearing", "integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts::fix-round-on-selected-findings AC-3 a not-reproduced selection is not work"] }
  "fix-round-on-selected-findings#AC-4": { tests: ["integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts::fix-round-on-selected-findings AC-4"] }
  "fix-round-on-selected-findings#AC-5": { tests: ["integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts::fix-round-on-selected-findings AC-5"] }
  "fix-round-on-selected-findings#AC-6": { tests: ["integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts::fix-round-on-selected-findings AC-6"] }
properties: []
extensions:
  "f-fd48d5a8226d":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-red-selected.test.ts::red --findings with selected findings > requires a repro test for a selected confirmed finding"
      - "integrations/specsmd/src/gate/loop/commands-red-selected.test.ts::red --findings with selected findings > requires a repro test for a selected unverified finding"
      - "integrations/specsmd/src/gate/loop/commands-red-selected.test.ts::red --findings with selected findings > names every selected finding when no repro test is linked"
    epoch: 5
  "f-75e2002d0700":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-red-selected.test.ts::red --findings with selected findings > requires a repro test for a selected confirmed finding"
      - "integrations/specsmd/src/gate/loop/commands-red-selected.test.ts::red --findings with selected findings > requires a repro test for a selected unverified finding"
      - "integrations/specsmd/src/gate/loop/commands-red-selected.test.ts::red --findings with selected findings > names every selected finding when no repro test is linked"
    epoch: 5
  "f-879cd561a67e":
    tests:
      - "integrations/specsmd/src/gate/loop/commands-resume-selection.test.ts::resume --fix rejects findings outside the work set > rejects a finding that predates the change"
      - "integrations/specsmd/src/gate/loop/commands-resume-selection.test.ts::resume --fix rejects findings outside the work set > rejects an advisory finding"
      - "integrations/specsmd/src/gate/loop/commands-resume-selection.test.ts::resume --fix rejects findings outside the work set > rejects a finding that needs a decision"
    epoch: 6
```

## Properties

none

## Manual Criteria

none. `fix-round-on-selected-findings#AC-6` (non-regression) is automated: the test keeps the existing `resume`
behaviour and fails at red on the new `status.selected_for_fix` field, which must stay empty when `--fix` is absent.

## Extensions

- `f-fd48d5a8226d` (epoch 5): `red --findings` does not require a repro test for a selected finding - `integrations/specsmd/src/gate/loop/commands-red-selected.test.ts::red --findings with selected findings > requires a repro test for a selected confirmed finding`, `integrations/specsmd/src/gate/loop/commands-red-selected.test.ts::red --findings with selected findings > requires a repro test for a selected unverified finding`, `integrations/specsmd/src/gate/loop/commands-red-selected.test.ts::red --findings with selected findings > names every selected finding when no repro test is linked`
- `f-75e2002d0700` (epoch 5): `red --findings` does not require a repro test for a selected finding - `integrations/specsmd/src/gate/loop/commands-red-selected.test.ts::red --findings with selected findings > requires a repro test for a selected confirmed finding`, `integrations/specsmd/src/gate/loop/commands-red-selected.test.ts::red --findings with selected findings > requires a repro test for a selected unverified finding`, `integrations/specsmd/src/gate/loop/commands-red-selected.test.ts::red --findings with selected findings > names every selected finding when no repro test is linked`
- `f-879cd561a67e` (epoch 6): `resume --extra-round --fix` accepts findings outside the work set - `integrations/specsmd/src/gate/loop/commands-resume-selection.test.ts::resume --fix rejects findings outside the work set > rejects a finding that predates the change`, `integrations/specsmd/src/gate/loop/commands-resume-selection.test.ts::resume --fix rejects findings outside the work set > rejects an advisory finding`, `integrations/specsmd/src/gate/loop/commands-resume-selection.test.ts::resume --fix rejects findings outside the work set > rejects a finding that needs a decision`
