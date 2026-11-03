---
stage: test
bolt: bolt-execution-run-state-93c27685
created: 2026-11-03T02:00:00Z
---

# Test Plan - bolt-execution (run state)

## Summary

Six existing test files were extended and one test file was added: 27 new tests, one of them a property test
(fast-check), and 6 existing tests were updated to the new behaviour of the plan Design. 31 planned tests are listed in
the traceability block (26 new, 5 updated); all of them fail against the current code on assertions only (no build, import, panic or
timeout failure). The other tests of the changed files pass. No stub files are needed (`stub_files: none`): every test
reaches the behaviour through existing exports, the `aidlc-run` CLI in process and the scheduler command seam.

Conventions the tests fix for the implementation:

- Named causes (run-named-causes#AC-1): a failure of a known class names the class literally (case-insensitive
  `missing worktree`, `bad record`, `lock timeout`, `git failure`) together with the path or the command
  (`memory-bank/intents/<intent>/run-state.json`, `memory-bank/intents/<intent>/.run-lock`, the worktree path,
  `aidlc-git bolt start <bolt>`, `git status`, `git worktree list`).
- Integration outcome: the integrate step returns the standard output of `aidlc-git integrate --json` in
  `StepOutput.stdout`; only `result.mode: "pr"` means "not merged". An exit 0 without a JSON document (the recorded steps
  of the existing tests, also `integration-fixes.test.ts` f-17a739ca29b0, outside the owned paths) still counts as merged.
  Mode `pr` and a non-zero exit leave the run active (`ended: null`, status unchanged) with the reason in the result
  (MR/PR title and body, or the `--continue` procedure / the error line); a merged run is `finished` during the events
  commit and `integrated` after it; a refused events commit rejects with its cause and leaves the run `finished`.
- Run record: a retried finish reuses the record of its run; the record carries the note `run-started:<started>`.
- Finish serialization: the integration of `integrateRun` runs under `withLock` of a directory
  `<git-common-dir>/aidlc/finish-<topic-hash>.lock` of the topic worktree.
- Subagent prefix: `subagentCommandPrefix(worktree, bolt)` returns
  `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent AIDLC_BOLT=<bolt>; cd <worktree> && `; the brief shows it and the
  hook accepts it.
- `commitCoordinatorEvents` rejects a refused commit with an `AidlcError` that is not a `RefusalError` and names the
  event log and the work tree.

Updated existing tests: `integration.test.ts` and `finish.test.ts` conflict tests (were "leaves the run finished",
now "leaves the run active"; ids renamed to `run-finish-integration-state#AC-2 ...`); `finish.test.ts`
`aidlc-run-wiring#AC-4 finish integrates ...` also expects `--json` on `aidlc-git integrate`; `brief.test.ts`
`bolt-runner-contract#AC-4 ... cd prefix` and `worker-profile.test.ts` `AC-5 f-7b8b525c51f4 ...` use the prefix with
`AIDLC_BOLT`; `worker-profile.test.ts` `AC-2 f-10f49f9141c2 ... subagent worker redirect` calls
`subagentCommandPrefix(fx.worktree, fx.bolt)` (passes before and after the change).

Regression test, not planned (it passes before the change): `start.test.ts` `run-start-admission-lock AC-2 regression:
a start retried after a failed git step leaves one run entry of the bolt` (the rollback already removes the starting
run; the repeated-record defect of AC-2 is the run record of `finish`, f-36c84f023cb4).

Notes for the implementation and the reviewers:

- `subagentCommandPrefix` gains the parameter `bolt`; until it exists, `npm run typecheck` reports the two-argument
  calls in `brief.test.ts` and `worker-profile.test.ts` (vitest strips types, so the red run fails on assertions).
- `findings-r3.test.ts` (outside the owned paths) sends the old prefix `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent;
  cd <worktree> && ` and expects `allow`; `findings-r1.test.ts` reads the old prefix in
  `.claude/agents/aidlc-bolt-worker.md`. The hook keeps accepting the old prefix, or those files are amended by their
  owners.
- `integration.test.ts` and `integration-fixes.test.ts` use a topic root that is not a git repository
  (`/work/trees/feature-x`); the finish lock must not fail for a topic root without a resolvable git common dir, or
  those tests fail.
- A new `run/run-state.test.ts` is outside the owned paths (write denied by the profile), so the run-state tests are in
  `run/scheduler/state-causes.test.ts` (owned `run/scheduler/**`).
- The two lock-timeout tests wait for the default `withLock` timeout (10 s each).
- Not run here: typecheck, eslint and prettier (outside the worker permission profile); they run with the green gate.

Findings covered by repro tests: f-73cc62097fa7 (pr mode), f-7465aeea0ea4 (non-zero exit), f-36c84f023cb4 (retried
finish record), f-3221f77da662 (events commit before integrated, refusal reported), f-3525e85cfeae (events commit error
class), f-597880414246 (concurrent starts), f-7392304439b9 (serialized finishes), f-7f705d4025a8 (missing bolt worktree),
f-c7caf78bc189 (rollback error appended), f-dc0c768f980c (git step after creation names branch and worktree),
f-e0c4032fb970 (`findRunOfWorktree` reports), f-17db53f730a2 and f-f2f5b5b7d843 (`AIDLC_BOLT` in the subagent prefix).
f-819d59671d8d is closed by `finish.test.ts` `aidlc-run-wiring#AC-4 finish integrates ...`. Test-only findings
f-912a58adb5b4, f-45133c0a7644 (already asserted by `start.test.ts` `bolt-runner-contract#AC-6 ...`, comparison with a
real start) and f-3650b45734e6 (already asserted by `brief.test.ts` `bolt-runner-contract#AC-4 the brief sends every
question ...`) cannot fail before a change; they are listed under the manual criterion run-named-causes#AC-2.

## Tests

- `integrations/specsmd/src/run/start.test.ts` - two concurrent starts at `max_parallel_bolts: 1` admit exactly one
  (exit 0 and exit 3 with `limit:max_parallel_bolts=1`) and record one run; property over N concurrent starts and
  limit L (run-start-admission-lock#AC-1); named causes of `start`: missing worktree on `--resume`, bad record in
  `run-state.json`, lock timeout of the run-state lock, git failure of `aidlc-git bolt start` with its exit code, a
  failing rollback appended after the original error (exit code kept, no "the run was rolled back"), a git step that
  fails after the worktree was created names the command, the branch and the worktree (run-named-causes#AC-1)
- `integrations/specsmd/src/run/finish.test.ts` - a finish retried after a refused completion leaves one run record
  with the note `run-started:<started>` (run-start-admission-lock#AC-2); `bolt_integration: pr` prints the MR/PR text
  in the result, no integrated status, run active; the real git integration calls `aidlc-git integrate --json`
  (run-finish-integration-state#AC-1); a conflict exits with the integrate code and the procedure and leaves the run
  active (run-finish-integration-state#AC-2); named causes of `finish`: missing bolt worktree, bad record in
  `run-state.json` (run-named-causes#AC-1)
- `integrations/specsmd/src/run/integration.test.ts` - `integrateRun`: pr result of the injected and of the real
  integrate step (with `--json`) leaves the run active and not integrated (run-finish-integration-state#AC-1); a
  conflict and a refusal (non-zero exits) leave the run active with the reason and the code
  (run-finish-integration-state#AC-2); the run is `finished` during the events commit and `integrated` after it; a
  refused events commit rejects with its cause and leaves the run `finished` (run-finish-integration-state#AC-3); two
  concurrent finishes in one topic worktree never integrate at once and each runs while a `finish-*.lock` exists in
  `<git-common-dir>/aidlc` (run-finish-integration-state#AC-4); a failing `git status` of the integrate step is named
  as a git failure with the command and the topic worktree (run-named-causes#AC-1)
- `integrations/specsmd/src/run/questions/commit-events.test.ts` - a refused commit of `events.jsonl` (held
  `index.lock`) rejects with an `AidlcError` that is not a `RefusalError`, naming the event log and the work tree
  (run-finish-integration-state#AC-3)
- `integrations/specsmd/src/run/brief.test.ts` - the subagent brief shows the prefix with `AIDLC_BOLT=<bolt>`, equal to
  `subagentCommandPrefix(worktree, bolt)` (run-start-admission-lock#AC-3)
- `integrations/specsmd/src/hook/worker-profile.test.ts` - `subagentCommandPrefix(worktree, bolt)` is the prefix with
  `AIDLC_BOLT` and the hook allows a subagent worker command behind it without escalation; a marker override after the
  new prefix is still escalated (run-start-admission-lock#AC-3)
- `integrations/specsmd/src/run/scheduler/state-causes.test.ts` (new) - `findRunOfWorktree` rejects with a git failure
  naming `git worktree list` and the path outside a repository, and with a bad record naming `run-state.json` for an
  unreadable run state; the `state` command names a bad record with the file and a lock timeout of `--set-handle`
  with the lock directory (run-named-causes#AC-1)

## Stubs

- none: no interface is missing; the new behaviour is reached through existing exports, so a missing behaviour fails on
  an assertion.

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
  "run-start-admission-lock#AC-1":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission and recording under one lock > run-start-admission-lock#AC-1 two concurrent starts at the limit max_parallel_bolts 1 admit exactly one and record one run"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission and recording under one lock > run-start-admission-lock#AC-1 property: for any number N of concurrent starts above the limit L, exactly L are admitted"
  "run-start-admission-lock#AC-2":
    tests:
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish run record and integration outcome > run-start-admission-lock#AC-2 a finish retried after a refused completion leaves one run record of the run, noted run-started with the start time of the run"
  "run-start-admission-lock#AC-3":
    tests:
      - "integrations/specsmd/src/hook/worker-profile.test.ts::run-start-admission-lock AC-3: AIDLC_BOLT in the prefix of a subagent bolt worker > run-start-admission-lock#AC-3 the prefix of a subagent bolt worker exports AIDLC_BOLT of its bolt and the hook accepts a command that starts with it"
      - "integrations/specsmd/src/hook/worker-profile.test.ts::worker-permission-profile AC-4, AC-5: marker removal of a bound worker > AC-5 f-7b8b525c51f4 a marker override after the prefix of a subagent bolt worker is escalated"
      - "integrations/specsmd/src/run/brief.test.ts::brief of a started run > run-start-admission-lock#AC-3 the brief of a subagent worker gives the command prefix that exports AIDLC_BOLT of its bolt next to AIDLC_ROLE and AIDLC_BACKEND"
      - "integrations/specsmd/src/run/brief.test.ts::brief of a started run > bolt-runner-contract#AC-4 an Orca brief names the AIDLC_ROLE=worker marker and a subagent brief names agent_id and the cd prefix"
  "run-finish-integration-state#AC-1":
    tests:
      - "integrations/specsmd/src/run/integration.test.ts::integration outcome of a finished run > run-finish-integration-state#AC-1 with bolt_integration pr the bolt is not taken as merged: the run stays active, is not integrated and the MR/PR text is reported"
      - "integrations/specsmd/src/run/integration.test.ts::integration outcome of a finished run > run-finish-integration-state#AC-1 the real integrate step runs aidlc-git integrate with --json and its pr result leaves the run active and not integrated"
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish run record and integration outcome > run-finish-integration-state#AC-1 finish with bolt_integration pr reports the MR/PR text, does not report the run integrated and leaves it active"
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish integration on real git repositories > aidlc-run-wiring#AC-4 finish integrates the bolt branch whose record the worker completed, from the topic worktree, without running the completion script, marks the run integrated and commits the events"
  "run-finish-integration-state#AC-2":
    tests:
      - "integrations/specsmd/src/run/integration.test.ts::integration outcome of a finished run > run-finish-integration-state#AC-2 a non-zero exit of aidlc-git integrate leaves the run active with the reason, for a conflict and for a refusal"
      - "integrations/specsmd/src/run/integration.test.ts::integration of a finished run > run-finish-integration-state#AC-2 an integration conflict leaves the run active and not integrated, commits no events and returns the integrate code with the --continue procedure"
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish integration with injected steps > run-finish-integration-state#AC-2 an integration conflict leaves the run active and not integrated, commits no events, prints the --continue procedure and exits with the integrate code"
  "run-finish-integration-state#AC-3":
    tests:
      - "integrations/specsmd/src/run/integration.test.ts::integration outcome of a finished run > run-finish-integration-state#AC-3 a merged run is marked integrated only after the events commit"
      - "integrations/specsmd/src/run/integration.test.ts::integration outcome of a finished run > run-finish-integration-state#AC-3 a refused events commit is reported with its cause and the run stays finished, not integrated"
      - "integrations/specsmd/src/run/questions/commit-events.test.ts::commit of coordinator events > run-finish-integration-state#AC-3 a refused commit of the event log is a named error, not a RefusalError, that names the event log and the topic worktree"
  "run-finish-integration-state#AC-4":
    tests:
      - "integrations/specsmd/src/run/integration.test.ts::integration outcome of a finished run > run-finish-integration-state#AC-4 two finishes in one topic worktree run their integrations one after the other under a lock in the git common dir"
  "run-named-causes#AC-1":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start named causes > run-named-causes#AC-1 start --resume of a run whose worktree is missing names the missing worktree and its path"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start named causes > run-named-causes#AC-1 start with an invalid run entry in run-state.json names the bad record and the file"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start named causes > run-named-causes#AC-1 start while the run-state lock is held names the lock timeout and the lock directory"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start named causes > run-named-causes#AC-1 a failed aidlc-git bolt start names the git failure and the command and keeps its exit code"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start named causes > run-named-causes#AC-1 a failing rollback is appended to the error of the failed start and never replaces it"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start named causes > run-named-causes#AC-1 a git step that fails after aidlc-git created the worktree names the command, the branch and the worktree and claims no rollback of them"
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish named causes > run-named-causes#AC-1 finish of a run whose bolt worktree is missing names the missing worktree and its path and leaves the run active"
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish named causes > run-named-causes#AC-1 finish with an invalid run entry in run-state.json names the bad record and the file"
      - "integrations/specsmd/src/run/integration.test.ts::named causes of the integration of a finished run > run-named-causes#AC-1 a failing git command of the integration names the git failure, the command and the topic worktree and leaves the run active"
      - "integrations/specsmd/src/run/scheduler/state-causes.test.ts::findRunOfWorktree named causes > run-named-causes#AC-1 a failing git worktree list is reported as a git failure with the command and the path, not as no run"
      - "integrations/specsmd/src/run/scheduler/state-causes.test.ts::findRunOfWorktree named causes > run-named-causes#AC-1 an unreadable run-state.json is reported as a bad record with the file, not skipped"
      - "integrations/specsmd/src/run/scheduler/state-causes.test.ts::state command named causes > run-named-causes#AC-1 state with an invalid run entry names the bad record and the file"
      - "integrations/specsmd/src/run/scheduler/state-causes.test.ts::state command named causes > run-named-causes#AC-1 state --set-handle while the run-state lock is held names the lock timeout and the lock directory"
  "run-named-causes#AC-2":
    manual: "Settlement of the listed findings is a record, not behaviour: vc-03-implementation-notes.md lists every finding id of FR-2 with exactly one of fixed (the repro test named in vc-02-test-plan.md), already closed (f-819d59671d8d, closing test finish.test.ts aidlc-run-wiring#AC-4 finish integrates ...) or accepted (rationale). Test-only findings f-912a58adb5b4, f-45133c0a7644 and f-3650b45734e6 cannot have a test that fails before a change (reason: test-only); the assertions already exist (start.test.ts bolt-runner-contract#AC-6, brief.test.ts bolt-runner-contract#AC-4 question rule) or are added by the implementation notes. Checked at CP-C against the settlement table of vc-01-plan.md."
properties:
  - { ref: "run-start-admission-lock#AC-1", test: "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission and recording under one lock > run-start-admission-lock#AC-1 property: for any number N of concurrent starts above the limit L, exactly L are admitted" }
extensions: {}
```

## Properties

- `run-start-admission-lock#AC-1`: for any number N of concurrent starts above the limit L, exactly L are admitted,
  the others exit 3 with `limit:max_parallel_bolts=<L>`, and the run state holds exactly L runs -
  `integrations/specsmd/src/run/start.test.ts::aidlc-run start admission and recording under one lock > run-start-admission-lock#AC-1 property: for any number N of concurrent starts above the limit L, exactly L are admitted`;
  generator: fast-check N in 2..4 (bolts `long`, `many`, `short`, `simple` of the fixture, no dependencies, disjoint
  owned paths) and L in 1..N-1, written to `execution.yaml` with `min_free_memory_mb: 1024`; 4 runs plus the example
  N=2, L=1, fixed seed, `endOnFailure`. The first free-memory query of each start waits at a barrier until every start
  has arrived (or 3 s after the first arrival), so all admissions read the run state before any start records its run.

## Manual Criteria

- `run-named-causes#AC-2`: the settlement of every listed finding id is a record in `vc-03-implementation-notes.md`
  (fixed with the repro test, already closed with the closing test, accepted with the rationale); test-only findings
  f-912a58adb5b4, f-45133c0a7644, f-3650b45734e6 have no failing-before test; checked at CP-C against the settlement
  table of `vc-01-plan.md`.

## Extensions

Tests added in the verify loop, one entry per load-bearing finding. Record the same links in the `extensions` map of
the traceability block with the lock epoch that included them.

- none yet.
