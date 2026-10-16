---
stage: test
bolt: checkpoint-reject-gate-eaffd9bd
created: 2026-10-09T12:56:05Z
---

# Test Plan - checkpoint-reject

## Summary

Two test files. `commands-checkpoint-reject.test.ts` holds 13 planned tests (one per automated criterion, names
starting with `<story> AC-<n>`) and 1 unplanned regression test. `checkpoint-reject-guard.test.ts` holds 2 unplanned
regression tests. No property tests (the plan states none). No stubs: the plan declares no stub files, and the behavior
is reached through the existing `aidlc-gate checkpoint` command, run in process against a fixture bolt in a temporary
git repository (`Project` from `src/gate/loop/test-helpers.ts`).

Before the change `--reject` is an unknown option (exit 2, `Unknown option '--reject'`). Every planned test therefore
fails on an assertion about phase, files, history or message text, and the negative tests (AC-4, AC-5) assert that the
message names the required phase or the missing option, which the unknown-option error does not.

Families of cases are case tables iterated inside one test with a labelled assertion message, so each criterion maps to
one test id.

## Tests

- `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts`
  - `reject-tests-checkpoint` AC-1..AC-6: CP-B reject from `locking` to `test-authoring`, lock archived to
    `verification/gates/test-lock-rejected-0-1.json` with the original content, `lock_epoch` 0, `lock_pending` false;
    red and lock after the reject produce epoch 1 with the hash of the changed test file; the red attempt counter
    (`attempts["red-0"]`) survives the reject and the next red reports attempt 2; refusals in `planning`,
    `test-authoring` and after CP-B (exit 2, message names `locking`, state/lock/gates byte-identical); missing or blank
    `--reason` / `--approved-by` (exit 2, message names the option, nothing changed); full sequence
    reject -> red -> lock -> CP-B -> green passes with the `tamper` step `pass`.
  - `reject-plan-and-report-checkpoints` AC-1..AC-4: CP-A and CP-C rejects keep the phase and leave the checkpoint
    unrecorded; a later CP-A approval succeeds; wrong phase exits 2 naming the required phase and changes nothing.
  - `record-checkpoint-rejection` AC-1, AC-2, AC-4: history entry
    `{ at, event: "checkpoint-rejected", from, to, detail: "<name> rejected by <approver>: <reason>" }` for each of
    plan, tests and report, and `validateLoopState` returns no issues; `status --json` after a CP-B reject has
    `next: aidlc-gate red --bolt <id>`; with a fixed clock, `report` and `complete-check` of a full pass with
    rejections at CP-A, CP-B and CP-C return the same report document and conditions as the same pass without them.
  - Unplanned regression for `record-checkpoint-rejection#AC-3`: a state file without rejections validates and
    `status` loads it.
- `integrations/specsmd/src/hook/checkpoint-reject-guard.test.ts` - unplanned regression for
  `guard-checkpoint-reject#AC-1` and `#AC-2`: `aidlc-gate checkpoint ... --reject ...` forms (plain, with global
  options, bin path, inside a compound command) are denied with the human-only message for every role, and allowed in
  the main session.

## Stubs

none

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason. `criteria` stays a flat map keyed by criterion reference however
many criteria the bolt has; it is not split or paginated. Write `properties: []` when there are no property tests and
`extensions: {}` until the verify loop adds entries.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "reject-tests-checkpoint#AC-1": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::reject-tests-checkpoint AC-1 returns the bolt from locking to test-authoring and archives the unapproved lock"] }
  "reject-tests-checkpoint#AC-2": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::reject-tests-checkpoint AC-2 lets red and lock pass again and locks the changed tests as epoch 1"] }
  "reject-tests-checkpoint#AC-3": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::reject-tests-checkpoint AC-3 keeps the red attempt counter of the round across the reject"] }
  "reject-tests-checkpoint#AC-4": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::reject-tests-checkpoint AC-4 exits 2 naming phase locking outside locking or after CP-B, and changes nothing"] }
  "reject-tests-checkpoint#AC-5": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::reject-tests-checkpoint AC-5 exits 2 and changes nothing when --reason or --approved-by is missing or blank"] }
  "reject-tests-checkpoint#AC-6": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::reject-tests-checkpoint AC-6 runs reject, red, lock, CP-B and green without a tamper failure"] }
  "reject-plan-and-report-checkpoints#AC-1": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::reject-plan-and-report-checkpoints AC-1 records a CP-A rejection and keeps phase planning without the plan checkpoint"] }
  "reject-plan-and-report-checkpoints#AC-2": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::reject-plan-and-report-checkpoints AC-2 records a CP-C rejection and keeps phase reporting without the report checkpoint"] }
  "reject-plan-and-report-checkpoints#AC-3": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::reject-plan-and-report-checkpoints AC-3 approves the plan after a CP-A rejection"] }
  "reject-plan-and-report-checkpoints#AC-4": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::reject-plan-and-report-checkpoints AC-4 exits 2 naming the required phase and changes nothing in a wrong phase"] }
  "record-checkpoint-rejection#AC-1": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::record-checkpoint-rejection AC-1 appends a schema-valid checkpoint-rejected entry with name, approver, reason and time"] }
  "record-checkpoint-rejection#AC-2": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::record-checkpoint-rejection AC-2 points status next to the red gate after a CP-B reject"] }
  "record-checkpoint-rejection#AC-3": { manual: "Non-regression, already true before the change, so a planned test cannot fail at red. Covered by the unplanned regression test 'regression: a state file written without rejections still loads and validates' in integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts and by the existing state tests; checked at CP-C." }
  "record-checkpoint-rejection#AC-4": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::record-checkpoint-rejection AC-4 report and complete-check behave the same with rejections in the history"] }
  "guard-checkpoint-reject#AC-1": { manual: "Already enforced: the Bash guard treats every aidlc-gate checkpoint call as human-only (src/hook/bash-rules.ts), so a planned test cannot fail at red. Covered by the unplanned regression test in integrations/specsmd/src/hook/checkpoint-reject-guard.test.ts; checked at CP-C." }
  "guard-checkpoint-reject#AC-2": { manual: "Already allowed in the main session, so a planned test cannot fail at red. Covered by the unplanned regression test in integrations/specsmd/src/hook/checkpoint-reject-guard.test.ts; checked at CP-C." }
properties: []
extensions:
  "f-d5fc745a05d8": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject-findings.test.ts::f-d5fc745a05d8 red after a CP-B reject > keeps the red report of the rejected lock and writes the next red to a new report file"], epoch: 3 }
  "f-7838512ca49c": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject-findings.test.ts::f-7838512ca49c red attempt counting after a CP-B reject > numbers the first red after the reject as attempt 2 when the rejected lock came from a first-run pass", "integrations/specsmd/src/gate/loop/commands-checkpoint-reject-findings.test.ts::f-7838512ca49c red attempt counting after a CP-B reject > counts the red behind the rejected lock against max_red_attempts"], epoch: 3 }
  "f-4838a64ecacb": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject-findings.test.ts::f-4838a64ecacb CP-B reject before lock > returns the bolt to test-authoring without an archive when red passed and lock was not run"], epoch: 3 }
  "f-8becec9cade3": { tests: ["integrations/specsmd/src/gate/loop/commands-checkpoint-reject-findings.test.ts::f-8becec9cade3 archive name of a rejected lock > never overwrites an existing test-lock-rejected archive when the numbering has a gap"], epoch: 3 }
```

## Properties

none

## Manual Criteria

- `record-checkpoint-rejection#AC-3`: non-regression, true before the change; regression test
  `commands-checkpoint-reject.test.ts::regression: a state file written without rejections still loads and validates`;
  checked at CP-C.
- `guard-checkpoint-reject#AC-1`: already enforced by `src/hook/bash-rules.ts`; regression test
  `checkpoint-reject-guard.test.ts::checkpoint --reject is human-only > denies every --reject form inside a role run with the human-only message`;
  checked at CP-C.
- `guard-checkpoint-reject#AC-2`: already allowed in the main session; regression test
  `checkpoint-reject-guard.test.ts::checkpoint --reject is human-only > allows every --reject form in the main session`;
  checked at CP-C.

## Extensions

Round 1 fix loop, lock epoch 3, file `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-findings.test.ts`
(new; locked test files unchanged). Expected behavior follows the bolt owner's decisions recorded for round 1.

- `f-d5fc745a05d8` (epoch 3): Red after CP-B reject reuses the attempt number and overwrites a red report -
  `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-findings.test.ts::f-d5fc745a05d8 red after a CP-B reject > keeps the red report of the rejected lock and writes the next red to a new report file`
- `f-7838512ca49c` (epoch 3): AC-3 'one red attempt' vs. failed-only counter; red report reused after reject -
  `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-findings.test.ts::f-7838512ca49c red attempt counting after a CP-B reject > numbers the first red after the reject as attempt 2 when the rejected lock came from a first-run pass`; `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-findings.test.ts::f-7838512ca49c red attempt counting after a CP-B reject > counts the red behind the rejected lock against max_red_attempts`
- `f-4838a64ecacb` (epoch 3): CP-B reject before lock crashes with internal ENOENT error (exit 1) -
  `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-findings.test.ts::f-4838a64ecacb CP-B reject before lock > returns the bolt to test-authoring without an archive when red passed and lock was not run`
- `f-8becec9cade3` (epoch 3): Archive number derived from file count can overwrite an existing archive -
  `integrations/specsmd/src/gate/loop/commands-checkpoint-reject-findings.test.ts::f-8becec9cade3 archive name of a rejected lock > never overwrites an existing test-lock-rejected archive when the numbering has a gap`
- `f-944c2c6e3b54`: Lock archived before state is saved; failed save leaves locking epoch 1 without a lock - no test:
  not triggerable deterministically through the public command. `test-lock.json`, the state file and the temporary
  file of the atomic state write all live in `verification/`, so any permission change on that directory makes the
  lock rename fail before the state write; a read-only `state.json` does not fail the write (it is replaced by rename
  in a writable directory); the new state is built from a state that already passed `validateLoopState` and only gains
  string fields, so it cannot fail validation. Checked at CP-C by review of the reject path.
- `f-07452ae6216c`: Boolean `reject` lacks the is/has/can prefix - naming only (info), no test.

Note for the bolt owner: under decision 1 (a CP-B reject consumes the red attempt behind the rejected lock, next attempt
= highest attempt of the round + 1), the locked test
`commands-checkpoint-reject.test.ts::reject-tests-checkpoint AC-3 keeps the red attempt counter of the round across the reject`
(failed red as attempt 1, passing red as attempt 2, lock, reject, red) expects attempt 2, while the decision yields
attempt 3; that test needs an amendment when the fix lands.

## Amendments

- Conflict `c-99710929cc2c` (resolved as `test-wrong`): the test
  `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::record-checkpoint-rejection AC-4 report and complete-check behave the same with rejections in the history`
  compared full `report` documents of two separate fixture repositories whose commits had different timestamps, so
  `base_commit` differed regardless of rejections. Both runs now execute with fixed `GIT_AUTHOR_DATE` and
  `GIT_COMMITTER_DATE` (identity is already fixed by the git test environment), so commit hashes match and the full
  report comparison is deterministic. Other assertions are unchanged; test id and criterion mapping are unchanged.
- Conflict `c-9a0638479b9f` (resolved as `test-wrong`, developer decision 1: a CP-B reject consumes the red attempt
  behind the rejected lock; the next red gets the highest red attempt of the round + 1, never rewrites an existing
  `gates/red-<round>-<n>.json`, and counts against `max_red_attempts`). Two tests amended, ids and criterion mapping
  unchanged:
  - `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::reject-tests-checkpoint AC-3 keeps the red attempt counter of the round across the reject`:
    failed red (attempt 1), passing red (attempt 2), lock, reject, red. The counter `red-0` is 2 after the reject
    (was 1), the red after the reject is attempt 3 (was 2) and passes, `red-0-1.json` and `red-0-2.json` are
    byte-identical before and after (sha256), and `red-0-3.json` exists.
  - `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts::record-checkpoint-rejection AC-4 report and complete-check behave the same with rejections in the history`:
    the plain run's `gates` are exactly red 1 and green 1; the rejected run's `gates` must equal red 1, a copy of red 1
    with `attempt: 2` (the red after the CP-B reject), and green 1. All other `report` keys must be equal, and the
    `complete-check` conditions, exit codes 0 and phase `complete` are asserted as before.
