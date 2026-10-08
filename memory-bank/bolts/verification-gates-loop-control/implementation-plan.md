---
stage: plan
bolt: verification-gates-loop-control
created: 2026-10-05T22:20:00Z
---

## Implementation Plan: verification-gates-loop-control

### Objective

Wire `aidlc-gate` (design 7.1-7.3): loop state with a validated phase machine (4.3), the ledger and test-gates
libraries behind the commands, the termination decision (4.8), the completion gate (4.9, 8.4) and the conflict channel
(4.6 step 2). Spawning of subagents and hook entrypoints are out of scope.

### Deliverables (owned paths only)

`integrations/specsmd/src/gate/loop/` (every module has a co-located `*.test.ts`):

| Module | Responsibility |
|--------|----------------|
| `types.ts` | `aidlc-loop-state/v1` types, phases, escalation, pending outputs, gate references |
| `phases.ts` | transition table of design 4.3, which command owns which transition, `next` hints per phase |
| `state.ts` | state construction, hand-written validator, atomic canonical read/write, history entries |
| `paths.ts` | bolt directory layout (`memory-bank/bolts/<id>/...`), bolt id validation |
| `context.ts` | command context: repository root, clock, bolt file (type check), `verification/.lock` wrapper |
| `conflicts.ts` | `conflicts.json`: open/resolve, pending amendments, validator |
| `decide.ts` | pure termination decision, table of design 4.8 |
| `complete-check.ts` | completion conditions (design 4.9 and 8.4), pass/fail list with exit code |
| `report.ts` | `aidlc-gate report --json` aggregate (rounds, gates, findings, locks, residual risks) |
| `commands-*.ts` | command handlers: `init/status/phase/checkpoint`, `gates` (red, lock, green), `rounds` (expect, ingest, triage-plan, tally), `control` (decide, escalate, resume, finding accept, abort), `conflict`, `output` (render, report, complete-check) |
| `gate-cli.ts` | `CliSpec` of `aidlc-gate` for `src/shared/cli.ts` |

`integrations/specsmd/src/bin/aidlc-gate.ts` - entry point (`runMain(gateCliSpec)`).
`integrations/specsmd/src/schema/loop-state.schema.json` - published schema of `state.json` and `conflicts.json`.
`integrations/specsmd/testdata/verification-gates-loop-control/**` - fixture project for in-process CLI tests and a golden
for `report --json`.

### State model (`aidlc-loop-state/v1`)

`phase`, `round` (number of the current or last verify round, `0` before the first green), `base_commit`, `config`
(effective configuration snapshot of the test-gates library), `extra_rounds_used`, `attempts` (counter per `<gate>-<round>`),
`checkpoints` (`plan`, `tests`, `report` with approver and time), `last_red`, `last_red_pass`, `last_green` (gate
references with the reviewed tree), `lock_pending`, `lock_epoch`, `pending_outputs` (registered by `expect`; the hook
bolt reads and updates `hook_blocks` and `status`), `round_stats` (work-set sizes and decision per round),
`escalation`, `abort`, `history`.

Gate round index: the red and green gates run with `round = state.round`; a green pass increments `state.round` and
enters `verifying`. `decide` = `fix` sets `extending-tests`; `red --findings` then `lock` returns to `implementing`.

### Decisions where the design leaves room

1. **Command ownership of transitions.** `phase --set` performs only transitions without a dedicated command
   (`planning -> test-authoring` after CP-A, `deciding -> extending-tests` after a `fix` decision). Any other known transition
   exits 2 naming the owning command; an unknown transition exits 2. Setting the current phase again is an idempotent no-op.
2. **Reason code `repro-required`** (coordinator note 1). The ledger library never treats an `unverified` finding as
   load-bearing. `decide` therefore also computes the repro-required set `RR(r)`: OPEN, introduced, non-advisory, `unverified`
   findings of severity `>= medium` that are not `needs_decision`. `fix` is returned for `LB(r) + RR(r) != 0`, the work set
   `W(r) = LB(r) + RR(r)` replaces `LB(r)` in rows 6-8 of design 4.8, and row 5 (`clean`) requires `W(r)` empty. For
   `RR(r)` only, reasons carry `repro-required`. The ledger library is not changed: `red --findings` links the repro tests
   with `linkTests`; a finding that is `unverified` and whose repro fails for an accepted reason is set `confirmed` by the
   loop wiring (`refreshLoadBearing` makes it load-bearing); a repro that passes is `markNotReproduced`.
3. **Findings mode of red requires a repro test for every finding of the work set**, because only a linked repro test lets the
   gate mark a finding `FIXED`. A finding of the work set without a test of the new epoch fails the gate (exit 3).
4. **Escalation of exhausted attempts.** `red`/`green` failures count per `<gate>-<round>`; the failure that reaches
   `max_red_attempts`/`max_green_attempts` moves the phase to `awaiting-human` and exits 6. Tamper (exit 4) escalates at once.
5. **`resume`.** Without a flag it returns to the phase recorded in the escalation (`deciding` after a `decide`
   escalation, so a decision can be re-evaluated after `finding accept`). `--extra-round` is allowed after a `decide`
   escalation, bounded by `loop.max_extra_rounds` (exit 2 when used up), increments the effective round limit and sets
   `extending-tests`.
6. **Conflicts.** One open conflict at a time. `test-wrong` records a pending amendment (test file of the conflicting test)
   consumed by the next `lock`, phase `extending-tests`; `implementation-wrong` returns to `implementing`; `spec-wrong`
   aborts with the next step pointing to `bolt-replan`. `decide` in `awaiting-human` evaluates without writing, so an open
   conflict yields `escalate / conflict`.
7. **`complete-check` flips `reporting -> complete` on pass**; it is idempotent in `complete`. The condition list is exported as
   a pure function for hook use. Conditions: state present, phase, CP-C recorded, last decision `done`, last green passed and
   its reviewed tree equals the current tree, no open load-bearing finding, no open `needs_decision`, no open medium-or-higher
   introduced finding or `not-reproduced` finding without a human disposition, no open conflict, lock intact (exit 4 otherwise).
   A bolt whose `type` is not `tdd-verified-construction-bolt` returns exit 0 with `applicable: false`.
8. **Ingest** validates the three role reports with the ledger library (criteria from the traceability block of
   `vc-02-test-plan.md`), requires `base_commit` and `reviewed_tree` to equal the state and the last green report, and
   treats a role as failed only when `--failed-role` names it or the hook marked it `failed` in `pending_outputs`; any
   other missing or invalid report exits 7. Oscillation (regression record) makes `ingest` exit 6 after the ledger is saved.
   `markFixed` runs after ingestion of round `r+1` when the last green gate round is `r`.
9. **Gate advisory findings** (surviving mutants) are not ingested into the ledger (the library takes only verifier roles); they
   are reported in `report --json` under `gate_advisory`.
10. **`checkpoints.implement: human`** applies to the first green only: a green pass enters `awaiting-human` with resume
    target `verifying`.
11. **`abort`** sets `status: blocked` in `bolt.md`; `init --reinit` (phase `aborted` only) moves the previous
    `verification/` directory to `verification.aborted-<timestamp>/`.
12. Bolt id is validated as a kebab-case slug before any path is built; all paths are resolved below the repository root.

### Test-first order

1. Stub modules with the final exported signatures throwing `NotImplementedError`.
2. Tests per story from acceptance criteria and edge cases, plus table-driven tests for every row of the decide table and a
   property test for the phase machine (no transition leaves `complete` or `aborted`); run: every test must fail with the
   sentinel, not on syntax or import errors.
3. Implement module by module until green; run `npm run check -w integrations/specsmd`.

### Acceptance traceability

| Story | Acceptance criteria / edge cases | Test files |
|-------|----------------------------------|------------|
| loop-state-and-phases | AC-1..5, EC-1..3 | `state.test.ts`, `phases.test.ts`, `commands-lifecycle.test.ts`, `commands-gates.test.ts`, `commands-rounds.test.ts`, `gate-cli.test.ts`, `schema.test.ts` |
| decide-termination | AC-1..7, EC-1..3 | `decide.test.ts`, `commands-control.test.ts` |
| complete-check-gate | AC-1..5, EC-1..2 | `complete-check.test.ts`, `commands-output.test.ts` |
| spec-test-conflict-channel | AC-1..4, EC-1..3 | `conflicts.test.ts`, `commands-conflict.test.ts` |
| end-to-end loop | clean pass, fix loop converges, repro-required, no-progress, oscillation, tamper, conflict, verifier failure | `loop-e2e.test.ts` |

### Risks

- Red and green gates take the whole `verification/.lock` while the test command runs; other commands wait up to the lock
  timeout (`AIDLC_GATE_LOCK_TIMEOUT_MS`, default 10 s) and then exit with the lock error.
- The hook bolt runs in parallel and reads `state.json`; its interface is the exported `readLoopState`, the schema file and
  the `pending_outputs` shape documented in the implementation walkthrough.
