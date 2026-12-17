---
stage: test
bolt: verification-gates-loop-control
created: 2026-10-06T03:00:00Z
---

## Test Report: verification-gates-loop-control

### Summary

- **Tests**: 1234/1234 passed in the workspace (65 files); 261 of them in `src/gate/loop` (16 files)
- **Coverage**: 95.30% statements, 89.60% branches, 99.13% functions (workspace; thresholds 80/75); `src/gate/loop` 96.87% statements, 89.68% branches, 99.02% functions (lowest modules: `report.ts` 88.78% lines, `conflicts.ts` 94.46%, `state.ts` 96.46%)
- **Checks**: `npm run check -w integrations/specsmd` exit 0 (typecheck, eslint with zero warnings, prettier check, vitest with coverage); `npm run build -w integrations/specsmd` emits `dist/bin/aidlc-gate.js` and the launcher `bin/aidlc-gate` prints the command list and returns the documented exit codes
- **Root `npm run check`** exits 4 only in its last step, `aidlc-sync verify`: drift of `.specsmd/aidlc/memory-bank.yaml` (the local edit that the `symbolic-ids` patch of another bolt records). The file is not touched by this bolt and the drift is identical on the base commit

### Test Files and Acceptance Criteria

| Story | Criterion | Evidence |
|-------|-----------|----------|
| loop-state-and-phases | AC-1 `init` creates `verification/` and `state.json` (phase planning, `base_commit`, config snapshot) | `commands-lifecycle.test.ts` "init (AC-1)" (snapshot, bolt override, schema check); `state.test.ts` "createState" |
| | AC-2 `phase --set implementing` from planning exits 2 | `commands-lifecycle.test.ts` "phase (AC-2)"; `phases.test.ts` (allowed and rejected transitions, final phases property) |
| | AC-3 `lock` then `checkpoint --name tests` -> implementing with timestamped approval | `commands-gates.test.ts` "lock and checkpoint tests (AC-3)", `commands-lifecycle.test.ts` "checkpoint (AC-3)" |
| | AC-4 `ingest` and `tally` update the ledger, phase `verifying -> triaging -> deciding` | `commands-rounds.test.ts` "ingest (AC-4)", "triage-plan and tally (AC-4)" |
| | AC-5 `--json` result with `next` | `commands-lifecycle.test.ts` "every command with --json returns a result with a next hint (AC-5)"; every command test reads the result |
| | EC already initialized, `--reinit` only for aborted | `commands-lifecycle.test.ts` "refuses an already initialized bolt", "re-initializes an aborted bolt" |
| | EC concurrent commands serialized by `verification/.lock` | `commands-lifecycle.test.ts` "serialization (edge case)" |
| | EC bolt type is not verified -> `init` exits 2 | `commands-lifecycle.test.ts` "exits 2 when the bolt type is not tdd-verified-construction-bolt" |
| decide-termination | AC-1 clean -> `done`, exit 0 | `decide.test.ts` row 5; `commands-control.test.ts` "done with reason clean (AC-1)" |
| | AC-2 open load-bearing in round 1 -> `fix`, exit 3, next round prepared | `decide.test.ts` row 9; `commands-control.test.ts` "fix with exit 3 ... (AC-2)" |
| | AC-3 round 3 -> `escalate` / `budget`, exit 6, `awaiting-human` | `decide.test.ts` row 6; `commands-control.test.ts` "escalates with reason budget (AC-3)" |
| | AC-4 `|LB(2)| >= |LB(1)|` -> `no-progress` | `decide.test.ts` row 7; `commands-control.test.ts` (AC-4); `loop-e2e.test.ts` "no-progress escalation" |
| | AC-5 regression -> `oscillation` over `fix` | `decide.test.ts` row 4 and precedence; `loop-e2e.test.ts` "oscillation" |
| | AC-6 `resume --extra-round` raises the limit and returns to `extending-tests` | `commands-control.test.ts` "resume (AC-6)" |
| | AC-7 `finding accept`, `escalate`, `abort` update ledger and state with the approver | `commands-control.test.ts` "finding accept (AC-7)", "escalate and abort" |
| | EC verifier failed, `needs_decision`, extra round used up | `decide.test.ts`; `commands-control.test.ts`; `loop-e2e.test.ts` "verifier failure" |
| | Coordinator note 1: unverified findings of severity >= medium routed to the fix loop | `decide.test.ts` "repro-required findings"; `commands-control.test.ts` "routes an unverified medium finding ..."; `loop-e2e.test.ts` "repro-required" (failing repro -> confirmed -> FIXED; passing repro -> not-reproduced -> disposition at CP-C; missing repro test fails the gate) |
| complete-check-gate | AC-1 all conditions hold -> exit 0 | `complete-check.test.ts`; `commands-output.test.ts` "passes with exit 0 and lists every condition"; `loop-e2e.test.ts` "clean pass" |
| | AC-2 production file changed after green -> exit 3 naming the tree mismatch | `complete-check.test.ts`; `commands-output.test.ts` (AC-2) |
| | AC-3 open load-bearing finding -> exit 3 listing it | `complete-check.test.ts`; `commands-output.test.ts` (AC-3) |
| | AC-4 modified locked test -> exit 4 | `complete-check.test.ts`; `commands-output.test.ts` (AC-4) |
| | AC-5 `--json` lists every condition | `complete-check.test.ts`, `commands-output.test.ts` |
| | EC not a verified bolt -> exit 0 `not-applicable`; missing state -> exit 3 | `commands-output.test.ts` |
| spec-test-conflict-channel | AC-1 `conflict` records `c-<hash>` and sets `awaiting-human` | `commands-conflict.test.ts` "conflict (AC-1)", `conflicts.test.ts` |
| | AC-2 `resolve test-wrong` -> `extending-tests` with an amendment right used by the next lock | `commands-conflict.test.ts` "conflict resolve" (amendment recorded in `test-lock.json`; refused without it) |
| | AC-3 `resolve spec-wrong` aborts and points to `bolt-replan` | `commands-conflict.test.ts` (AC-3) |
| | AC-4 `decide` with an open conflict escalates `conflict` | `commands-control.test.ts`; `loop-e2e.test.ts` "spec/test conflict" |
| | EC test id not in the lock -> exit 2; `implementation-wrong` -> `implementing` | `commands-conflict.test.ts` |

Further coverage: `report.test.ts` (golden `testdata/verification-gates-loop-control/report.golden.json`), `schema.test.ts`
(published schema against the validators), `gate-cli.test.ts` (command specification, usage errors, plain output, a
sub-directory of the work tree, outside git), `loop-e2e.test.ts` (tamper then resume; verifier failure).

### Notes

- Red observed before implementation: every test failed with `not implemented` against stubs (214 tests; `paths`, `state` and
  `schema` suites failed at load for the same reason or the missing schema file).
- Two corrections to the tests after the first full run, both about the test fixture or an arithmetic slip of the scenario and
  not about expected behavior: the fixture authored tests before `init` (the work tree must be clean at `init`), and the
  oscillation scenario needed two findings in round 1 so that round 2 shows progress (design row 7 otherwise escalates first).
  No test was weakened or deleted.
- Test commands are `node` scripts, so the tests are hermetic; Go is not exercised by the loop tests (the report format is read by the test-gates library).
