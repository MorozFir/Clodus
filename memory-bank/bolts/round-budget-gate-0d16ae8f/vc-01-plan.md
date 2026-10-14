---
stage: plan
bolt: round-budget-gate-0d16ae8f
created: 2026-10-11T13:40:00Z
---

# Plan - round-budget

## Objective

Add `aidlc-gate budget` (raise `max_rounds` and `max_extra_rounds` of a running bolt, with a history in the loop
state) and `aidlc-gate resume --extra-round --fix <ids>` (a fix round for selected open findings after `decide`
returned `done` or after a decide escalation), with support in `decide`, `status`, `report`, the loop state schema and
the human-only Bash rule. Stories: raise-loop-budget, fix-round-on-selected-findings.

## Criteria

Copied verbatim from the story files.

### raise-loop-budget

- `raise-loop-budget#AC-1`: **Given** a bolt in any phase except complete and aborted, **When** `aidlc-gate budget --bolt <id> --add-rounds 1 --reason <text> --approved-by <human>` runs, **Then** the effective `max_rounds` grows by 1 and a history entry with time, approver, reason, old and new limits is appended
- `raise-loop-budget#AC-2`: **Given** `--add-extra-rounds 2`, **When** the command runs, **Then** `max_extra_rounds` grows by 2 and a later `resume --extra-round` succeeds where it failed before
- `raise-loop-budget#AC-3`: **Given** a missing reason or approver, a non-positive value, or phase complete/aborted, **When** the command runs, **Then** it exits with a usage error and the state is unchanged
- `raise-loop-budget#AC-4`: **Given** budget changes, **When** `status` and `report` run, **Then** they show the effective limits and the change history
- `raise-loop-budget#AC-5`: **Given** the bash hook, **When** a non-human role runs `aidlc-gate budget`, **Then** it is denied like the other human-only commands
- `raise-loop-budget#AC-6`: **Given** a state file written before this change, **When** it is loaded, **Then** it is accepted and has an empty budget history
- Edge cases: `none`

### fix-round-on-selected-findings

- `fix-round-on-selected-findings#AC-1`: **Given** phase reporting after decide returned done and open findings f1,f2, **When** `resume --extra-round --fix f1,f2 --approved-by <human>` runs, **Then** the phase becomes extending-tests, the extra round is counted and f1,f2 are stored as selected for fix
- `fix-round-on-selected-findings#AC-2`: **Given** an unknown or closed finding id, **When** the command runs, **Then** it fails naming the id and the state is unchanged
- `fix-round-on-selected-findings#AC-3`: **Given** selected findings without repro tests, **When** decide runs after the round, **Then** they count as work (repro required) and decide does not return done
- `fix-round-on-selected-findings#AC-4`: **Given** selected findings that are fixed or explicitly accepted, **When** decide runs, **Then** they no longer block done
- `fix-round-on-selected-findings#AC-5`: **Given** no extra round left, **When** `resume --extra-round --fix` runs, **Then** it fails with a hint to raise the budget with `aidlc-gate budget`
- `fix-round-on-selected-findings#AC-6`: **Given** `resume --extra-round` without `--fix`, **When** it runs, **Then** behaviour is unchanged
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`; also changed outside the globs:
  `integrations/specsmd/src/schema/loop-state.schema.json` (optional keys `budget_history` and `selected_for_fix`).
- `test_globs`: profile defaults.
- `stub_files`: `integrations/specsmd/src/gate/loop/commands-budget.ts` (new module exporting `runBudget`; the stub
  throws `NotImplementedError`; it is not registered in `gate-cli.ts` yet, so before the change `budget` is an
  unknown command and the planned tests fail on assertions about exit codes, state and messages).
- Public interfaces touched: `aidlc-gate budget` (`--bolt`, `--add-rounds`, `--add-extra-rounds`, `--reason`,
  `--approved-by`); `aidlc-gate resume` option `--fix <ids>`; `aidlc-gate status` and `report` output fields
  (`limits`, `budget_history`, `selected_for_fix`); loop state keys `budget_history` and `selected_for_fix`
  (`aidlc-loop-state/v1`, optional); history event `budget-raised`; `humanOnlyCommand` in `src/hook/bash-rules.ts`.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `raise-loop-budget#AC-1` | `integrations/specsmd/src/gate/loop/commands-budget.test.ts` :: `raise-loop-budget AC-1` | |
| `raise-loop-budget#AC-2` | `integrations/specsmd/src/gate/loop/commands-budget.test.ts` :: `raise-loop-budget AC-2` | |
| `raise-loop-budget#AC-3` | `integrations/specsmd/src/gate/loop/commands-budget.test.ts` :: `raise-loop-budget AC-3` | |
| `raise-loop-budget#AC-4` | `integrations/specsmd/src/gate/loop/commands-budget.test.ts` :: `raise-loop-budget AC-4` | |
| `raise-loop-budget#AC-5` | `integrations/specsmd/src/hook/bash-rules-budget.test.ts` :: `raise-loop-budget AC-5` | |
| `raise-loop-budget#AC-6` | `integrations/specsmd/src/gate/loop/commands-budget.test.ts` :: `raise-loop-budget AC-6` | |
| `fix-round-on-selected-findings#AC-1` | `integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts` :: `fix-round-on-selected-findings AC-1` | |
| `fix-round-on-selected-findings#AC-2` | `integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts` :: `fix-round-on-selected-findings AC-2` | |
| `fix-round-on-selected-findings#AC-3` | `integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts` :: `fix-round-on-selected-findings AC-3` | |
| `fix-round-on-selected-findings#AC-4` | `integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts` :: `fix-round-on-selected-findings AC-4` | |
| `fix-round-on-selected-findings#AC-5` | `integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts` :: `fix-round-on-selected-findings AC-5` | |
| `fix-round-on-selected-findings#AC-6` | `integrations/specsmd/src/gate/loop/commands-resume-fix.test.ts` :: `fix-round-on-selected-findings AC-6` | Non-regression: `resume --extra-round` without `--fix` already behaves as specified, so the test cannot fail at red; the test author makes the oracle fail through an assertion on the new state keys being absent or on the `--fix` hint staying out of the message. If that is not possible the criterion is `manual` and the unplanned regression test covers it. |

Tests run the gate CLI in process against a fixture bolt in a temporary repository (as `loop-e2e.test.ts` and
`commands-checkpoint-reject.test.ts` do) with the helpers of `test-helpers.ts`. Assertions check messages, state file
content and exit codes, because before the change `budget` is an unknown command that already exits 2. Subtests have
static names; a test that covers several phases or invalid inputs loops inside one test body. The planned tests aim at
changed-line coverage of at least 0.8 for `commands-budget.ts`, the changed parts of `commands-control.ts`, `decide.ts`,
`state.ts`, `report.ts`, `commands-lifecycle.ts` and `bash-rules.ts`.

## Properties

none

## Security Surface

- Entry points: `--add-rounds`, `--add-extra-rounds`, `--reason`, `--approved-by`, `--bolt` of `aidlc-gate budget`;
  `--fix`, `--approved-by` of `aidlc-gate resume`; the Bash command line inspected by `aidlc-hook pre-tool-use`.
- Trust boundaries: the reason, the approver and the finding ids are free text stored in `state.json`; the bolt id is
  validated by the existing context code before any path use; finding ids are matched against the ledger and never
  used as paths.
- Sinks: atomic write of `verification/state.json` under the gate lock; the history `detail`; `status` and `report`
  output.
- Human-only: `budget` raises limits that bound the loop, so a role run must not call it; the Bash guard denies it
  next to `checkpoint`, `resume` and `abort`.

## Loop Budget

| Key | Value | Justification |
|-----|-------|---------------|
| `max_rounds` | 3 (project default) | The change is additive and spread over `decide`, `state`, `report`, `resume`, the schema and the hook; three rounds fit one fix round after the first review and one confirmation round. |
| `max_extra_rounds` | 2 (project default 1) | The code area is shared with an open topic (`fix/gate-test-scan-each`) and the state schema is a compatibility surface, so a second human-granted round is likely worth its cost; this bolt delivers the commands that raise the budget, so the budget is set explicitly instead of relying on a later raise. |

The values are written to the `verification.loop` override in `bolt.md` before `aidlc-gate init`.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `loop.max_extra_rounds` | 2 | See "Loop Budget". |
| `stub_files` | `integrations/specsmd/src/gate/loop/commands-budget.ts` | The new command module that the CLI registration will import; stub declared before `init`. |

## Interpretations Recorded for CP-A

1. `budget` needs at least one of `--add-rounds` and `--add-extra-rounds`; each value is a positive decimal integer
   (`1`, `2`, ...); `0`, negative, fractional and non-numeric values exit 2. `--reason` and `--approved-by` must be
   non-blank.
2. `budget` is allowed in every phase except `complete` and `aborted`; it does not change the phase and does not clear
   an escalation. It writes the new limits to `config.loop.max_rounds` and `config.loop.max_extra_rounds` of the state
   snapshot and appends an entry to the new optional state key `budget_history`:
   `{ at, approved_by, reason, max_rounds: { from, to }, max_extra_rounds: { from, to } }`; it also appends a history
   event `budget-raised`. `extra_rounds_used` keeps its meaning, so the effective round limit stays
   `max_rounds + extra_rounds_used`.
3. A state file without `budget_history` is valid; when loaded it is returned with `budget_history: []` (the same for
   `selected_for_fix`). The schema file gets both keys as optional.
4. `resume --extra-round --fix <ids>`: `--fix` requires `--extra-round`; the value is a comma-separated list of finding
   ids (trimmed, deduplicated, no empty item); every id must be an OPEN finding of the ledger, otherwise exit 2 naming
   the first offending id. The check runs before the counters change, so a failed call leaves the state unchanged.
5. The selection is stored as a new optional state key `selected_for_fix`, an array of
   `{ round, findings, approved_by, at }`, where `round` is the number of the extra round (`state.round + 1`).
6. `decide` takes the open selected findings into the work set: a selected OPEN finding that is `unverified`, or
   `confirmed` without being load-bearing, counts as repro-required (the same set `red --findings` demands tests for);
   once its repro test is linked it is load-bearing by the existing rule; `FIXED` and `ACCEPTED` findings leave the
   work set. A selected finding marked `not-reproduced` or `predates` is not work (no failing test can prove a fix);
   the human accepts or defers it.
7. The "no extra round left" error of `resume --extra-round --fix` appends the hint
   `raise the budget first: aidlc-gate budget --bolt <id> --add-extra-rounds 1 --reason <text> --approved-by <name>`;
   the message of `resume --extra-round` without `--fix` stays unchanged.
8. `status` adds `limits` (`max_rounds`, `max_extra_rounds`, `extra_rounds_used`, `effective_max_rounds`),
   `budget_history` and `selected_for_fix` to the result and a `budget:` line when the history is not empty; `report`
   adds `limits`, `budget_history` and `selected_for_fix` to the document.
9. The Bash rule adds `budget` to the human-only commands in the same form as `checkpoint`, `resume` and `abort`.

## Prior Decisions

none (`memory-bank/standards/decision-index.md` does not exist)
