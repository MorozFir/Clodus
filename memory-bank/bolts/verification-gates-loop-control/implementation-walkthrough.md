---
stage: implement
bolt: verification-gates-loop-control
created: 2026-10-06T02:55:00Z
---

## Implementation Walkthrough: verification-gates-loop-control

### Summary

`aidlc-gate` (`src/bin/aidlc-gate.ts`, specification in `src/gate/loop/gate-cli.ts`) wires every command of design 7.1 to the
ledger and test-gates libraries over a validated loop state (`verification/state.json`, `aidlc-loop-state/v1`). Tests were
written first against stub modules (214 tests failed with `not implemented`, three suites failed at load for the same reason
and the schema suite for the missing schema file), then the modules were implemented until green.

### Structure Overview

| Module | Role |
|--------|------|
| `types.ts` | state, escalation, pending-output, gate-reference and conflict types; phase list |
| `paths.ts` | `memory-bank/bolts/<id>/...` layout; bolt id must be a kebab-case slug |
| `phases.ts` | transition table of design 4.3 (`transitionOwner`), `nextCommand` hint per state |
| `state.ts` | `createState`, `validateLoopState`, `readLoopState`/`writeLoopState` (canonical JSON, atomic), `moveTo`, `logEvent`; a corrupt or foreign file raises `StateInvalidError` (exit 4) |
| `conflicts.ts` | `conflicts.json` (`aidlc-conflicts/v1`): `addConflict`, `resolveConflict`, `pendingAmendment`, `consumeAmendments` |
| `decide.ts` | `decideTermination` (pure, rows of design 4.8), `workSets`, `buildDecideInput` |
| `complete-check.ts` | `evaluateCompletion` (pure condition list and exit code), `gatherCompletionInput` |
| `report.ts` | `buildReportDocument` (pure, golden-tested) and `gatherReportInput` |
| `context.ts` | repository root, clock (seconds precision), bolt type check, `verification/.lock` wrapper, `escalated`, `reply` |
| `commands-lifecycle.ts` | `init`, `status`, `phase`, `checkpoint` |
| `commands-gates.ts` | `red` (planned and `--findings`), `lock` (epoch 1, extension, amendment), `green` |
| `commands-rounds.ts` | `expect`, `ingest`, `triage-plan`, `tally` |
| `commands-control.ts` | `decide`, `escalate`, `resume`, `finding accept`, `abort` |
| `commands-conflict.ts` | `conflict`, `conflict resolve` |
| `commands-output.ts` | `render`, `report`, `complete-check` |

`src/schema/loop-state.schema.json` publishes the schema of `state.json`; its `$defs/conflicts-file` describes `conflicts.json`.

### Completed Work

- [x] story loop-state-and-phases - state, phase machine, `init|status|phase|checkpoint|expect|ingest|tally|render|report` plus the wiring of `red`, `lock`, `green`, `triage-plan`
- [x] story decide-termination - `decide` rows of design 4.8, `resume --extra-round`, `finding accept`, `escalate`, `abort`
- [x] story complete-check-gate - `complete-check` with the condition list and exit codes 0, 3, 4
- [x] story spec-test-conflict-channel - `conflict`, `conflict resolve`, amendment right consumed by `lock`

### Key Decisions

See `implementation-plan.md` (decisions 1-12). Points settled during implementation:

- **Exit codes.** `red`/`green` failure 3; attempt limit reached (`loop.max_red_attempts`, `loop.max_green_attempts`) 6 with phase `awaiting-human`; tamper 4 (state and lock files that cannot be read count as tamper); `ingest` with a regression record 6 after the ledger is saved; missing or invalid role output and missing verdicts 7; uncommitted production or test files at `init` 3; an unknown or wrongly typed bolt, a repeated `init`, a transition that is not allowed and every blank approver 2; missing config 5; outside a git work tree 5.
- **`lock` wiring.** `red` pass sets `lock_pending`; `lock` creates epoch 1 in `locking`, an extension in `extending-tests` (the red report of the findings run supplies the finding ids) or an amendment when a resolved `test-wrong` conflict has an unused amendment right; the extension or amendment moves the phase to `implementing`.
- **Repro-required findings (coordinator note 1).** The ledger library is unchanged. `decide` adds the reason code `repro-required`; `red --findings` links the repro tests with `linkTests`, sets an `unverified` finding to `confirmed` through the library helpers (`cloneLedger`, `appendHistory`, `refreshLoadBearing`) and uses `markNotReproduced` for a repro that passes. `ingest` of round `r+1` calls `markFixed` with every linked repro test as passing when the last green gate ran for round `r`.
- **Gate round numbering.** `state.round` is the verify round that is running or ran last; gates run with `round = state.round`; a green pass increments it. Red/green reports are `gates/<gate>-<round>-<attempt>.json`.
- **Timestamps** have seconds precision (`2026-10-06T02:55:00Z`); the clock is injectable (`createGateCli({ now })`).
- **`--agent-id`** keeps the name given by design 7.1 and 6.4; its value must be a plain token because it becomes a JSON key of `pending_outputs`.

### Interface for the hook bolt

- Read `verification/state.json` with `readLoopState(path)` from `src/gate/loop/state.ts` (throws `StateInvalidError`) or parse it against `src/schema/loop-state.schema.json`.
- Fields used by the hook rules: `phase`, `round`, `config.profile_config.{production_globs,test_globs}`, `config.stub_files`, `pending_outputs[<agent_id>] = { role, round, output, finding?, lens?, hook_blocks, status }` (`output` is repository-relative; `status` `failed` is honored by `ingest`), `escalation`.
- `complete-check` flips `reporting -> complete` on pass; use `evaluateCompletion(await gatherCompletionInput(paths))` from `src/gate/loop/complete-check.ts` for a query without a state change.
- Commands that only a human may run (`checkpoint`, `finding accept`, `resume`, `abort`, `conflict resolve`) take `--approved-by`; denying them inside subagents is the hook's job.

### Deviations from the design

- Reason code `repro-required` and the work-set rule (design 4.8 lists only `LB`); requested by the coordinator.
- `decide` is a read-only evaluation when the phase is already `awaiting-human`, and a decision `fix` sets the phase `extending-tests` itself instead of printing `phase --set extending-tests`.
- `finding accept` has an extra flag `--force-critical`, required by the ledger library for a critical finding.
- Gate advisory findings (surviving mutants) are listed in `report` under `gate_advisory`; they are not ingested into the ledger because the library accepts only verifier roles.
- Criteria for the functional report come from the traceability block of `vc-02-test-plan.md`; the stories are not parsed.

### Dependencies Added

- [x] none
