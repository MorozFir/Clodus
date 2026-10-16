---
intent: gate-round-budget-0d16ae8f
phase: inception
status: complete
created: 2026-10-11T13:29:00.000Z
updated: 2026-10-11T13:29:00.000Z
git:
  topic_branch: fix/gate-round-budget
  base_branch: dev
  topic_worktree: /home/morozfir/orca/workspaces/Clodus/fix-gate-round-budget
  inception_branch: fix/gate-round-budget--inception--gate-round-budget-0d16ae8f
  operations_branch: null
  inception_integrated_commit: 3ab368777059454ca2a8fa21ed7f21f987f65cfc
---

# Requirements: gate-round-budget-0d16ae8f

## Intent Overview

**Type**: Enhancement (brown-field; `aidlc-gate` of intent `verification-agents`).

The verify loop budget (`loop.max_rounds`, `loop.max_extra_rounds`) is snapshotted at `aidlc-gate init` and cannot be
raised afterwards: `resume --extra-round` fails with `no extra round left: 1 of 1 used`. When no load-bearing finding is
open, `decide` returns `done`, so a human cannot run a fix round for confirmed non-load-bearing findings (for example a
medium security bypass). Bolts end with open findings and need separate follow-up bolts.

### Observed

Bolt `research-gateway-routing` (intent `researcher-agent`) and bolt `research-gateway-guard`: rounds exhausted with
confirmed medium findings the developer approved for fixing; the gate refused another round (`decide` -> `done`,
`resume --extra-round` -> `no extra round left`). The workaround was a dedicated follow-up bolt per case.

### Expected

The loop budget is agreed with the human at the plan stage and can be raised by a human at any non-terminal phase;
a human can start a fix round for selected non-load-bearing findings even after `decide` returned `done`.

### Affected components

`integrations/specsmd/src/gate/loop/commands-control.ts` (`resume`), new command module for `budget`,
`gate-cli.ts` (registration), `decide.ts`, `state.ts` / `types.ts` (budget history), `report.ts` (budget changes in the
report), `src/schema/loop-state.schema.json`, `src/hook/bash-rules.ts` (human-only commands),
`.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` (overlay),
`docs/en/verification/loop.md`, `docs/ru/verification/loop.md`.

## Decisions (developer, 2026-10-11)

| # | Decision |
|---|----------|
| D1 | Plan stage: `vc-01-plan.md` has a mandatory "Loop budget" section (`max_rounds`, `max_extra_rounds`, justification); the CP-A question asks the human to confirm or change it; approved values go to the `verification.loop` override in `bolt.md` before `aidlc-gate init` |
| D2 | Raise at any time: `aidlc-gate budget --bolt <id> --add-rounds <n> [--add-extra-rounds <n>] --reason <text> --approved-by <human>` in any non-terminal phase; the change is applied to the snapshotted budget and recorded in the loop state history |
| D3 | Fix round on selected findings: `aidlc-gate resume --bolt <id> --extra-round --fix <finding-id>[,...] --approved-by <human>` is allowed after `decide` returned `done` (phase `reporting`) or after a decide escalation; the selected open findings must get repro tests in that round and `decide` treats them like load-bearing ones until fixed |
| D4 | Budget changes and selected findings appear in `vc-04-verification-report.md` (report command output) |
| D5 | Delivery: topic `fix/gate-round-budget` from `dev`; after completion it is merged `--no-ff` into `feature/researcher-agent` locally (bolt `research-gateway-guard` waits for it); the MR/PR to `dev` is opened by the developer |

## Functional Requirements

### FR-1: Budget command
- **Description**: `aidlc-gate budget` raises `max_rounds` and/or `max_extra_rounds` of a running bolt.
- **Acceptance Criteria**: allowed in every phase except `complete` and `aborted`; requires `--reason` and `--approved-by`;
  `--add-*` values are positive integers; the new limits are written to the state snapshot and an entry
  (time, approver, reason, old and new limits) is appended to the state history; `status` and `report` show the
  effective limits and the history; the command is human-only for the bash hook.
- **Priority**: Must
- **Related Stories**: raise-loop-budget

### FR-2: Fix round on selected non-load-bearing findings
- **Description**: `resume --extra-round --fix <ids>` starts a round that must fix the selected findings.
- **Acceptance Criteria**: accepted in phase `reporting` (after `decide` = `done`) and after a decide escalation;
  every id must be an open finding of the ledger, otherwise the command fails naming the id; the selected ids are
  stored as `selected_for_fix` of the round; `decide` adds them to the work set (repro required, then fixed) and
  returns `done` only when they are fixed or explicitly accepted; the extra round counts against
  `max_extra_rounds` (raise it with `budget` first if exhausted, with a hint in the error message).
- **Priority**: Must
- **Related Stories**: fix-round-on-selected-findings

### FR-3: Budget agreed at plan stage
- **Description**: the bolt type requires the loop budget in the plan and the CP-A question.
- **Acceptance Criteria**: the bolt type template lists the "Loop budget" section as mandatory in `vc-01-plan.md` and
  the CP-A summary includes it; the plan checkpoint text instructs to write the approved values into the
  `verification.loop` override before `init`; `docs/en|ru/verification/loop.md` describe budget agreement, `budget`
  and `resume --extra-round --fix`.
- **Priority**: Must
- **Related Stories**: plan-stage-loop-budget, document-round-budget

## Non-Functional Requirements

- Backwards compatible: existing state files without budget history load unchanged; `resume --extra-round` without
  `--fix` behaves as before.
- Tests are hermetic (no network); the bolt follows the project coding standards.

## Constraints

- TypeScript in `integrations/specsmd` only; no change to upstream-named files outside recorded overlays.
- Other open topics also edit `aidlc-gate` (`fix/gate-test-scan-each`): keep changes additive to ease merges.
