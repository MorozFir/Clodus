---
stage: test
bolt: bolt-execution-scheduler-44ef99e2
created: 2026-10-20T15:10:00Z
---

# Test Plan - bolt-execution (scheduler)

## Summary

Ten test files under `integrations/specsmd/src/run/scheduler/`, 92 tests, 6 property tests (fast-check, all with
`includeErrorInReport: true` so the report carries the sentinel text). 90 tests are linked to criteria; two seam tests
in `commands.test.ts` (usage errors, exit 2) are not linked to a story criterion and come from the plan's seam
contract. Two criteria are fully manual (`execution-limits#EC-5`, `loop-state-resume#AC-8`); three have a manual part
next to their tests (`execution-limits#AC-1`, `#AC-2`, `#AC-6`), all caused by the seam decisions of the plan.

Commands are driven through `runSchedulerCommand(argv, { root, now, ports })` with `--json`: success parses
`{"result": ...}` from stdout; failures look for `{"error": {"exit_code", "message"}}` on stdout or stderr and check the
exit code. Library functions named in the plan are called directly (`admitStart`, `recordRun`, `setHandle`,
`markFinished`, `resumeRun`, `parseExecutionLimits`, `loadExecutionLimits`, `limitsFromConfig`, `readMemAvailableMb`,
`resolveRefuters`, `withTestRunLock`, `testWorkersArg`, `buildPlan`, `computeNext`, `patternsOverlap`, `boltsOverlap`,
`assertOwnedPath`, `defaultPorts`). Fixtures: temporary roots with `memory-bank/intents/<intent>/requirements.md`
(topic `feature/demo`), `memory-bank/bolts/<id>/bolt.md` written by `test-helpers.ts`, `memory-bank/execution.yaml`
and `run-state.json` written directly in the stub-defined format. Cleanup, the loop fixture, the progress times, the
default integration port and the test-run lock use real temporary git repositories (topic branch in the main work tree,
bolt worktrees on `bolt/<id>`, integration merges with `Bolt:`/`Intent:` trailers). The Orca backend is a fake port
(`FakePorts`: worker map, stop record, `onStop` hook); git and the file system stay real.

Expected red: every linked test fails with `NotImplementedError` from a stub, except
`state.test.ts` "the published schema describes the run entries" (assertion: the stub schema has no properties) and
`test-lock.test.ts` "the lock of a live holder is not taken over" (assertion: the rejection has no `code:
"lock-timeout"`).

Interface decisions fixed by the stubs (for review at CP-B):
- `plan` result: `bolts[]` (`id`, `type`, `status`, `requires`, `enables`, `integrated`), `edges[]` as
  `{from, to}`, `waves`, `overlaps[]` as `{bolts: [a, b], patterns: [pa, pb]}` (ids sorted), sorted `notes`.
- `next` result: `ready`, `blocked[]` as `{bolt, reasons}`, `running`, `limits` (flat keys incl. `tests.max_workers`,
  each `{value, source}`), `notes`. A bolt is running while its latest run has no `ended`; a started bolt that is not
  integrated (also finished) blocks overlapping bolts.
- Note `duplicate-requires:<id>` names the duplicated required id.
- Run entry: story fields plus `limits` snapshot, `notes`, optional `resumes` (0-based index); timestamps ISO UTC with
  seconds (`YYYY-MM-DDTHH:MM:SSZ`). The lock is `withLock` on `runStateLockDir(root, intent)`.
- `state` result: `runs[]` with `index`, reported `status` (`running|lost|unknown` for runs without `ended`),
  `recorded_status`, `resume_hint` (`aidlc-gate status --bolt <id>` for a verified bolt, the stage otherwise, plus
  `aidlc-run start <id> --resume`), `probe_notes`, `last_commit`, `last_phase_change` (last `phase` event of the
  worktree's `verification/state.json`), `last_progress` (later of the two; heartbeats ignored); plus `ready`,
  `blocked`, `running`, `limits` as `next` computes them.
- `cleanup` result: `removed`, `kept` (reason `running|unmerged|dirty`), `absent`; items `{bolt, kind:
  worker|worktree|branch, target}`; exit 3 when anything is kept.
- Test-run lock: `withLock` on `<git-common-dir>/aidlc/test-run.lock`; result `{value, waited, waitMs}`.

## Tests

- `integrations/specsmd/src/run/scheduler/overlap.test.ts` - pattern table, braces, trailing slash, case, entry
  refusals, implicit bolt and unit directories, first conflicting pair; properties no-false-negative and symmetry
  (owned-paths-overlap AC-1, AC-2, AC-6, EC-1..3)
- `integrations/specsmd/src/run/scheduler/dag-plan.test.ts` - `plan` bolts/edges/waves, integration flag,
  enables-only edge, cycle, missing and foreign required bolts, EC-1..5, overlaps and owned-paths notes; property of
  the wave layering (bolt-dag-plan AC-1, AC-3..5, EC-1..5; owned-paths-overlap AC-1, AC-3, AC-5)
- `integrations/specsmd/src/run/scheduler/next.test.ts` - ready/blocked/running, cycle, status and integrated bolts,
  byte-identical output with sorted keys, default integration port compared with `IntegrationHistory` on a real
  repository, overlap reasons, started bolt until integrated, owned-paths-missing, three overlapping bolts, other
  intent, `max_parallel_bolts` with sources, memory threshold, unknown memory, zero threshold; properties of limits and
  determinism (bolt-dag-plan AC-2, AC-4, AC-6, AC-7; owned-paths-overlap AC-3..5, EC-4, EC-5; execution-limits AC-4,
  AC-5, EC-1, EC-3)
- `integrations/specsmd/src/run/scheduler/limits.test.ts` - accepted keys (fixture `execution-full.yaml`), backend
  values, runner configuration adapter, defaults and sources, invalid values and unknown keys (exit 5 naming file, key
  and type), wrong schema and broken YAML, `next`/`state` exit 5, quoted number, refuters precedence and warning,
  `MemAvailable` (fixtures `meminfo`, `meminfo-without-available`) (execution-limits AC-1..3, AC-5, AC-6, EC-4)
- `integrations/specsmd/src/run/scheduler/test-lock.test.ts` - two worktrees of one repository serialize through the
  lock in the common git directory, `--maxWorkers`, dead holder taken over, live holder not taken over
  (execution-limits AC-7, EC-2)
- `integrations/specsmd/src/run/scheduler/admit.test.ts` - start refused while an overlapping bolt runs (also with
  ignored limits), admitted after integration, memory refusal, `limits-ignored` recorded in the run
  (owned-paths-overlap AC-4; execution-limits AC-5)
- `integrations/specsmd/src/run/scheduler/state.test.ts` - run entries, handle and finish, refusals without an open
  run, concurrent writes, lock timeout and wait, published schema, write-sequence property, restart classification
  (running/lost/unknown, resume hints), idempotent classification, progress times per run, resume and its refusals,
  corrupted and wrongly shaped state (loop-state-resume AC-1, AC-3, AC-4, EC-1..3; evidence rows stall detection and
  restart)
- `integrations/specsmd/src/run/scheduler/commands.test.ts` - `state` output equals `next` for ready/blocked/running/
  limits, empty state, `--set-handle` and its refusal, usage errors (loop-state-resume AC-1, AC-2)
- `integrations/specsmd/src/run/scheduler/cleanup.test.ts` - removal of workers, worktrees and branches with runs
  marked `cleaned`, worker stopped while its worktree still exists, unregistered directories untouched, unmerged and
  dirty items kept (exit 3), `--bolt`, worktree removed by hand, running and starting runs kept (loop-state-resume
  AC-5, AC-6, EC-4, EC-5; evidence row cleanup order)
- `integrations/specsmd/src/run/scheduler/loop-fixture.test.ts` - DAG "A, B independent, C requires A and B" with the
  fake Orca backend and the real integration check: `next`, start, simulated restart (`state` twice, file unchanged),
  finish, integration, `next`, `cleanup`; overlapping A/B intervals, C after both integrations, no worktree or branch
  left (loop-state-resume AC-7; evidence row restart)
- `integrations/specsmd/src/run/scheduler/test-helpers.ts` - fixtures, fake ports, command runner, git helpers
- `integrations/specsmd/testdata/bolt-execution-scheduler-44ef99e2/` - `execution-full.yaml`, `meminfo`,
  `meminfo-without-available`

## Stubs

- `integrations/specsmd/src/run/scheduler/errors.ts` - `NotImplementedError` (sentinel), `RefusalError` (exit 3),
  `ConfigError` (exit 5)
- `integrations/specsmd/src/run/scheduler/types.ts` - data types (`BoltNode`, `Plan`, `NextResult`, `ExecutionLimits`,
  `LoadedLimits`, `RunEntry`, `RunState`, `ClassifiedRun`, `CleanupResult`)
- `integrations/specsmd/src/run/scheduler/ports.ts` - `SchedulerPorts`, `GitPort`, `defaultPorts`, `resolvePorts`
- `integrations/specsmd/src/run/scheduler/overlap.ts` - `patternsOverlap`, `boltsOverlap`, `assertOwnedPath`
- `integrations/specsmd/src/run/scheduler/dag.ts` - `readIntentBolts`, `buildPlan`
- `integrations/specsmd/src/run/scheduler/next.ts` - `computeNext`
- `integrations/specsmd/src/run/scheduler/limits.ts` - `DEFAULT_LIMITS` (spec values), `parseExecutionLimits`,
  `loadExecutionLimits`, `limitsFromConfig`, `readMemAvailableMb`, `resolveRefuters`
- `integrations/specsmd/src/run/scheduler/state.ts` - `runStatePath`, `runStateLockDir`, `readRunState`, `recordRun`,
  `setHandle`, `markFinished`, `resumeRun`, `classifyRuns`
- `integrations/specsmd/src/run/scheduler/admit.ts` - `admitStart`
- `integrations/specsmd/src/run/scheduler/cleanup.ts` - `cleanupIntent`
- `integrations/specsmd/src/run/scheduler/test-lock.ts` - `testRunLockPath`, `withTestRunLock`, `testWorkersArg`
- `integrations/specsmd/src/run/scheduler/commands.ts` - `runSchedulerCommand`
- `integrations/specsmd/src/run/scheduler/index.ts` - library entry re-exports
- `integrations/specsmd/src/schema/run-state.schema.json` - placeholder with `$schema`/`$id`/`title` only

Every function body raises `NotImplementedError` (promise-returning functions reject with it).

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "bolt-dag-plan#AC-1": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan plan > bolt-dag-plan#AC-1 plan prints bolts, edges and waves", "integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan plan > bolt-dag-plan#AC-1 plan reports integration from the integration check", "integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan properties > bolt-dag-plan#AC-1 every edge goes from a lower to a higher wave and each bolt is in one wave"] }
  "bolt-dag-plan#AC-2": { tests: ["integrations/specsmd/src/run/scheduler/next.test.ts::bolt-dag-plan next > bolt-dag-plan#AC-2 independent bolts are ready and the dependent bolt waits for both", "integrations/specsmd/src/run/scheduler/next.test.ts::bolt-dag-plan next > bolt-dag-plan#AC-2 the dependent bolt is ready once both are integrated"] }
  "bolt-dag-plan#AC-3": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan plan > bolt-dag-plan#AC-3 an enables-only edge is part of the DAG with a note"] }
  "bolt-dag-plan#AC-4": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan plan > bolt-dag-plan#AC-4 a cycle is refused with its path and no waves", "integrations/specsmd/src/run/scheduler/next.test.ts::bolt-dag-plan next > bolt-dag-plan#AC-4 next refuses a cycle with its path"] }
  "bolt-dag-plan#AC-5": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan plan > bolt-dag-plan#AC-5 a required bolt without bolt.md is refused naming both ids", "integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan plan > bolt-dag-plan#AC-5 a required bolt of another intent is outside the waves and satisfied only when integrated"] }
  "bolt-dag-plan#AC-6": { tests: ["integrations/specsmd/src/run/scheduler/next.test.ts::bolt-dag-plan next > bolt-dag-plan#AC-6 integrated bolts are never ready, running bolts are listed and blocked status is a reason"] }
  "bolt-dag-plan#AC-7": { tests: ["integrations/specsmd/src/run/scheduler/next.test.ts::bolt-dag-plan next > bolt-dag-plan#AC-7 repeated runs print the same bytes with sorted keys", "integrations/specsmd/src/run/scheduler/next.test.ts::bolt-dag-plan next > bolt-dag-plan#AC-7 the default integration port answers like the history check of aidlc-git bolt start", "integrations/specsmd/src/run/scheduler/next.test.ts::bolt-dag-plan properties > bolt-dag-plan#AC-7 plan and next print the same bytes on repeated runs"] }
  "bolt-dag-plan#EC-1": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan edge cases > bolt-dag-plan#EC-1 an intent without bolts has an empty plan"] }
  "bolt-dag-plan#EC-2": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan edge cases > bolt-dag-plan#EC-2 requires_bolts that is not a list of strings is refused like aidlc-git bolt start"] }
  "bolt-dag-plan#EC-3": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan edge cases > bolt-dag-plan#EC-3 a self-dependency is a cycle"] }
  "bolt-dag-plan#EC-4": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan edge cases > bolt-dag-plan#EC-4 duplicate requires entries are de-duplicated with a note"] }
  "bolt-dag-plan#EC-5": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan edge cases > bolt-dag-plan#EC-5 an unknown intent is refused"] }
  "owned-paths-overlap#AC-1": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan.test.ts::owned-paths-overlap plan > owned-paths-overlap#AC-1 plan refuses an owned_paths entry outside the repository", "integrations/specsmd/src/run/scheduler/overlap.test.ts::owned-paths-overlap patterns > owned-paths-overlap#AC-1 the pattern table of the story", "integrations/specsmd/src/run/scheduler/overlap.test.ts::owned-paths-overlap patterns > owned-paths-overlap#AC-1 owned_paths entries outside the repository are refused with exit 3", "integrations/specsmd/src/run/scheduler/overlap.test.ts::owned-paths-overlap properties > owned-paths-overlap#AC-1 overlap is symmetric"] }
  "owned-paths-overlap#AC-2": { tests: ["integrations/specsmd/src/run/scheduler/overlap.test.ts::owned-paths-overlap properties > owned-paths-overlap#AC-2 a path matching both patterns implies overlap"] }
  "owned-paths-overlap#AC-3": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan.test.ts::owned-paths-overlap plan > owned-paths-overlap#AC-3 plan lists overlapping pairs", "integrations/specsmd/src/run/scheduler/next.test.ts::owned-paths-overlap next > owned-paths-overlap#AC-3 of two overlapping ready bolts the first in id order is ready"] }
  "owned-paths-overlap#AC-4": { tests: ["integrations/specsmd/src/run/scheduler/admit.test.ts::owned-paths-overlap start > owned-paths-overlap#AC-4 start is refused while an overlapping bolt runs, also with ignored limits", "integrations/specsmd/src/run/scheduler/admit.test.ts::owned-paths-overlap start > owned-paths-overlap#AC-4 start is admitted after the overlapping bolt is integrated", "integrations/specsmd/src/run/scheduler/next.test.ts::owned-paths-overlap next > owned-paths-overlap#AC-4 a started bolt blocks an overlapping bolt until it is integrated"] }
  "owned-paths-overlap#AC-5": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan.test.ts::owned-paths-overlap plan > owned-paths-overlap#AC-5 plan notes bolts without owned_paths", "integrations/specsmd/src/run/scheduler/next.test.ts::owned-paths-overlap next > owned-paths-overlap#AC-5 a bolt without owned_paths runs only alone"] }
  "owned-paths-overlap#AC-6": { tests: ["integrations/specsmd/src/run/scheduler/overlap.test.ts::owned-paths-overlap bolts > owned-paths-overlap#AC-6 the bolt directories and the shared unit directory are not compared", "integrations/specsmd/src/run/scheduler/overlap.test.ts::owned-paths-overlap bolts > owned-paths-overlap#AC-6 a shared declared path still overlaps and the first conflicting pair is reported"] }
  "owned-paths-overlap#EC-1": { tests: ["integrations/specsmd/src/run/scheduler/overlap.test.ts::owned-paths-overlap patterns > owned-paths-overlap#EC-1 braces are expanded"] }
  "owned-paths-overlap#EC-2": { tests: ["integrations/specsmd/src/run/scheduler/overlap.test.ts::owned-paths-overlap patterns > owned-paths-overlap#EC-2 a trailing slash means the whole directory"] }
  "owned-paths-overlap#EC-3": { tests: ["integrations/specsmd/src/run/scheduler/overlap.test.ts::owned-paths-overlap patterns > owned-paths-overlap#EC-3 paths are case-sensitive"] }
  "owned-paths-overlap#EC-4": { tests: ["integrations/specsmd/src/run/scheduler/next.test.ts::owned-paths-overlap next > owned-paths-overlap#EC-4 of three pairwise overlapping bolts one is ready and each reason names the first"] }
  "owned-paths-overlap#EC-5": { tests: ["integrations/specsmd/src/run/scheduler/next.test.ts::owned-paths-overlap next > owned-paths-overlap#EC-5 a running bolt of another intent is not compared"] }
  "execution-limits#AC-1": { tests: ["integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits file > execution-limits#AC-1 every key of aidlc-execution/v1 is accepted", "integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits file > execution-limits#AC-1 every backend value is accepted", "integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits file > execution-limits#AC-1 the limits of a loaded runner configuration are adopted"], manual: "The JSON schema of memory-bank/execution.yaml (src/schema/execution.schema.json) is owned by bolt-execution-runner-44ef99e2 (seam 2); its presence and keys are checked on the integrated topic branch at CP-C" }
  "execution-limits#AC-2": { tests: ["integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits file > execution-limits#AC-2 a missing file gives the defaults", "integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits file > execution-limits#AC-2 absent keys take their defaults and present keys come from the file"], manual: "The bilingual defaults comment block of the committed memory-bank/execution.yaml is owned by bolt-execution-runner-44ef99e2 (seam 2); checked by reading the file on the integrated topic branch at CP-C" }
  "execution-limits#AC-3": { tests: ["integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits file > execution-limits#AC-3 invalid values and unknown keys exit 5 naming the file, the key and the type", "integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits file > execution-limits#AC-3 a wrong schema or broken YAML exits 5 naming the file", "integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits file > execution-limits#AC-3 next and state exit 5 on an invalid file"] }
  "execution-limits#AC-4": { tests: ["integrations/specsmd/src/run/scheduler/next.test.ts::execution-limits next > execution-limits#AC-4 max_parallel_bolts counts running bolts and limits are reported with their source", "integrations/specsmd/src/run/scheduler/next.test.ts::execution-limits properties > execution-limits#AC-4 ready respects max_parallel_bolts and never overlaps ready or running bolts"] }
  "execution-limits#AC-5": { tests: ["integrations/specsmd/src/run/scheduler/admit.test.ts::execution-limits start > execution-limits#AC-5 start is refused below the memory threshold", "integrations/specsmd/src/run/scheduler/admit.test.ts::execution-limits start > execution-limits#AC-5 ignored limits admit the start and the run records note limits-ignored", "integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits memory > execution-limits#AC-5 MemAvailable is read in MB and is unknown without the file or the line", "integrations/specsmd/src/run/scheduler/next.test.ts::execution-limits next > execution-limits#AC-5 free memory below the threshold blocks every candidate", "integrations/specsmd/src/run/scheduler/next.test.ts::execution-limits next > execution-limits#AC-5 unknown free memory skips the check with a note"] }
  "execution-limits#AC-6": { tests: ["integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits refuters > execution-limits#AC-6 the value of execution.yaml wins and a differing verification value warns naming both files"], manual: "Gate-side loading (src/gate/tests/config.ts calling resolveRefuters and printing the warning) is deferred to a follow-up (seam 4); the precedence rule is tested at library level, the wiring is a CP-C residual" }
  "execution-limits#AC-7": { tests: ["integrations/specsmd/src/run/scheduler/test-lock.test.ts::execution-limits test-run lock > execution-limits#AC-7 test runs of two worktrees are serialized by a lock in the common git directory", "integrations/specsmd/src/run/scheduler/test-lock.test.ts::execution-limits test-run lock > execution-limits#AC-7 vitest receives the worker count of tests.max_workers"] }
  "execution-limits#EC-1": { tests: ["integrations/specsmd/src/run/scheduler/next.test.ts::execution-limits next > execution-limits#EC-1 a limit above the number of ready bolts gives no limit reason"] }
  "execution-limits#EC-2": { tests: ["integrations/specsmd/src/run/scheduler/test-lock.test.ts::execution-limits test-run lock > execution-limits#EC-2 the lock of a dead holder is taken over", "integrations/specsmd/src/run/scheduler/test-lock.test.ts::execution-limits test-run lock > execution-limits#EC-2 the lock of a live holder is not taken over"] }
  "execution-limits#EC-3": { tests: ["integrations/specsmd/src/run/scheduler/next.test.ts::execution-limits next > execution-limits#EC-3 a zero threshold disables the memory check"] }
  "execution-limits#EC-4": { tests: ["integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits file > execution-limits#EC-4 a quoted number is a type error without coercion"] }
  "execution-limits#EC-5": { manual: "Bolt-level max_parallel_refuters override in bolt.md verification: is a gate behaviour that this bolt does not change (seam 4, gate wiring deferred); checked at CP-C against the unchanged gate configuration loader tests" }
  "loop-state-resume#AC-1": { tests: ["integrations/specsmd/src/run/scheduler/commands.test.ts::loop-state-resume state command > loop-state-resume#AC-1 state --set-handle records the handle of the latest run", "integrations/specsmd/src/run/scheduler/commands.test.ts::loop-state-resume state command > loop-state-resume#AC-1 state --set-handle refuses a bolt without an open run", "integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume run entries > loop-state-resume#AC-1 recordRun appends a starting run with the limits snapshot", "integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume run entries > loop-state-resume#AC-1 setHandle marks the run running and markFinished ends it", "integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume run entries > loop-state-resume#AC-1 setHandle and markFinished refuse a bolt without an open run", "integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume run entries > loop-state-resume#AC-1 concurrent writes keep every run and leave no temporary file", "integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume schema > loop-state-resume#AC-1 the published schema describes the run entries", "integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume schema > loop-state-resume#AC-1 any sequence of writes keeps one entry per run in call order and matches the schema"] }
  "loop-state-resume#AC-2": { tests: ["integrations/specsmd/src/run/scheduler/commands.test.ts::loop-state-resume state command > loop-state-resume#AC-2 state prints the runs with ready, blocked and running as next computes them", "integrations/specsmd/src/run/scheduler/commands.test.ts::loop-state-resume state command > loop-state-resume#AC-2 state without a state file prints an empty state"] }
  "loop-state-resume#AC-3": { tests: ["integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume restart > loop-state-resume#AC-3 after a restart orca runs follow their worker and subagent runs are lost with a resume hint", "integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume restart > loop-state-resume#AC-3 restart classification is idempotent and leaves the state file unchanged", "integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume restart > loop-state-resume#AC-3 state reports last commit, last phase change and last progress per run"] }
  "loop-state-resume#AC-4": { tests: ["integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume resume > loop-state-resume#AC-4 resumeRun reuses the worktree and the branch and links the previous run", "integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume resume > loop-state-resume#AC-4 resumeRun is refused when the recorded worktree is gone or the bolt has no run"] }
  "loop-state-resume#AC-5": { tests: ["integrations/specsmd/src/run/scheduler/cleanup.test.ts::loop-state-resume cleanup > loop-state-resume#AC-5 cleanup stops workers, removes worktrees and branches and marks the runs cleaned", "integrations/specsmd/src/run/scheduler/cleanup.test.ts::loop-state-resume cleanup > loop-state-resume#AC-5 the Orca worker is stopped before its worktree is removed", "integrations/specsmd/src/run/scheduler/cleanup.test.ts::loop-state-resume cleanup > loop-state-resume#AC-5 only registered bolt worktrees are removed"] }
  "loop-state-resume#AC-6": { tests: ["integrations/specsmd/src/run/scheduler/cleanup.test.ts::loop-state-resume cleanup > loop-state-resume#AC-6 an unmerged branch is kept with its reason and the rest is removed", "integrations/specsmd/src/run/scheduler/cleanup.test.ts::loop-state-resume cleanup > loop-state-resume#AC-6 a worktree with uncommitted changes is kept with its reason", "integrations/specsmd/src/run/scheduler/cleanup.test.ts::loop-state-resume cleanup > loop-state-resume#AC-6 --bolt limits cleanup to one bolt"] }
  "loop-state-resume#AC-7": { tests: ["integrations/specsmd/src/run/scheduler/loop-fixture.test.ts::loop-state-resume loop fixture > loop-state-resume#AC-7 two independent bolts run concurrently, the dependent bolt starts after both are integrated"] }
  "loop-state-resume#AC-8": { manual: ".gitignore is owned by bolt-execution-runner-44ef99e2 (its CP-A D6); checked with git check-ignore memory-bank/intents/<intent>/run-state.json on the integrated topic branch at CP-C" }
  "loop-state-resume#EC-1": { tests: ["integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume corrupted state > loop-state-resume#EC-1 a corrupted state file exits 5 naming the file and is not overwritten", "integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume corrupted state > loop-state-resume#EC-1 a state file of the wrong shape exits 5"] }
  "loop-state-resume#EC-2": { tests: ["integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume run entries > loop-state-resume#EC-2 a held lock makes a writer wait or fail with the lock timeout"] }
  "loop-state-resume#EC-3": { tests: ["integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume restart > loop-state-resume#EC-3 an unreachable Orca reports orca runs unknown with probe notes"] }
  "loop-state-resume#EC-4": { tests: ["integrations/specsmd/src/run/scheduler/cleanup.test.ts::loop-state-resume cleanup > loop-state-resume#EC-4 a worktree removed by hand is reported as already absent"] }
  "loop-state-resume#EC-5": { tests: ["integrations/specsmd/src/run/scheduler/cleanup.test.ts::loop-state-resume cleanup > loop-state-resume#EC-5 items of a running bolt are kept with reason running", "integrations/specsmd/src/run/scheduler/cleanup.test.ts::loop-state-resume cleanup > loop-state-resume#EC-5 a run that has not ended is never removed, also before its handle is set"] }
properties:
  - { ref: "owned-paths-overlap#AC-2", test: "integrations/specsmd/src/run/scheduler/overlap.test.ts::owned-paths-overlap properties > owned-paths-overlap#AC-2 a path matching both patterns implies overlap" }
  - { ref: "owned-paths-overlap#AC-1", test: "integrations/specsmd/src/run/scheduler/overlap.test.ts::owned-paths-overlap properties > owned-paths-overlap#AC-1 overlap is symmetric" }
  - { ref: "bolt-dag-plan#AC-7", test: "integrations/specsmd/src/run/scheduler/next.test.ts::bolt-dag-plan properties > bolt-dag-plan#AC-7 plan and next print the same bytes on repeated runs" }
  - { ref: "bolt-dag-plan#AC-1", test: "integrations/specsmd/src/run/scheduler/dag-plan.test.ts::bolt-dag-plan properties > bolt-dag-plan#AC-1 every edge goes from a lower to a higher wave and each bolt is in one wave" }
  - { ref: "execution-limits#AC-4", test: "integrations/specsmd/src/run/scheduler/next.test.ts::execution-limits properties > execution-limits#AC-4 ready respects max_parallel_bolts and never overlaps ready or running bolts" }
  - { ref: "loop-state-resume#AC-1", test: "integrations/specsmd/src/run/scheduler/state.test.ts::loop-state-resume schema > loop-state-resume#AC-1 any sequence of writes keeps one entry per run in call order and matches the schema" }
  - { ref: "bolt-dag-plan#AC-6", test: "integrations/specsmd/src/run/scheduler/properties-findings.test.ts::next invariant properties > f-9bf554f392b6 bolt-dag-plan#AC-6 integrated bolts are never ready, open runs are running and a blocked status is a reason" }
  - { ref: "execution-limits#EC-3", test: "integrations/specsmd/src/run/scheduler/properties-findings.test.ts::next invariant properties > f-9bf554f392b6 execution-limits#EC-3 a zero memory threshold never gives a memory reason or note" }
  - { ref: "execution-limits#AC-4", test: "integrations/specsmd/src/run/scheduler/properties-findings.test.ts::next invariant properties > f-9bf554f392b6 execution-limits#AC-4 ready fits the free slots and overlaps no ready, running or started bolt for any run history" }
  - { ref: "owned-paths-overlap#AC-6", test: "integrations/specsmd/src/run/scheduler/properties-findings.test.ts::overlap invariant properties > f-9bf554f392b6 owned-paths-overlap#AC-6 the bolt directory and the shared unit directory are never compared" }
extensions:
  "f-7958eb2fbac3": { tests: ["integrations/specsmd/src/run/scheduler/state-findings.test.ts::state reads git only in registered worktrees > f-7958eb2fbac3 loop-state-resume#AC-2 a recorded worktree that is not registered in git worktree list gets no git query"], epoch: 2 }
  "f-6e776c0e3d47": { tests: ["integrations/specsmd/src/run/scheduler/state-findings.test.ts::state after a resume > f-6e776c0e3d47 loop-state-resume#AC-4 a resumed run closes the run it resumes once the resumed run finished", "integrations/specsmd/src/run/scheduler/state-findings.test.ts::state after a resume > f-6e776c0e3d47 loop-state-resume#AC-4 runs marked cleaned after a resume are not reported lost"], epoch: 2 }
  "f-9c93b479b927": { tests: ["integrations/specsmd/src/run/scheduler/state-findings.test.ts::state after a resume > f-9c93b479b927 loop-state-resume#AC-3 a run resumed on an alive Orca worker leaves no lost run and no resume hint"], epoch: 2 }
  "f-364e909fd077": { tests: ["integrations/specsmd/src/run/scheduler/admit-findings.test.ts::start next to a failed bolt > f-364e909fd077 execution-limits#AC-4 a bolt whose latest run failed does not take the free slot of a start", "integrations/specsmd/src/run/scheduler/admit-findings.test.ts::start next to a failed bolt > f-364e909fd077 owned-paths-overlap#AC-4 a bolt whose latest run failed does not block an overlapping start"], epoch: 2 }
  "f-11032a68b8d1": { tests: ["integrations/specsmd/src/run/scheduler/cleanup-findings.test.ts::cleanup with a failing Orca worker stop > f-11032a68b8d1 loop-state-resume#AC-6 a failing stop of an already stopped worker does not abort the cleanup of another bolt", "integrations/specsmd/src/run/scheduler/cleanup-findings.test.ts::cleanup with a failing Orca worker stop > f-11032a68b8d1 loop-state-resume#AC-6 a worker that cannot be stopped is kept and the other bolt is cleaned"], epoch: 2 }
  "f-9757cbdc44e8": { tests: ["integrations/specsmd/src/run/scheduler/cleanup-findings.test.ts::cleanup when the main work tree is not on the topic branch > f-9757cbdc44e8 loop-state-resume#AC-5 merged bolt branches are deleted when the main work tree is on another branch"], epoch: 2 }
  "f-c8bb75cdbbe3": { tests: ["integrations/specsmd/src/run/scheduler/dag-plan-findings.test.ts::unreadable bolt.md of the intent > f-c8bb75cdbbe3 bolt-dag-plan#AC-5 plan refuses a malformed bolt.md with exit 3 naming the bolt", "integrations/specsmd/src/run/scheduler/dag-plan-findings.test.ts::unreadable bolt.md of the intent > f-c8bb75cdbbe3 bolt-dag-plan#AC-5 next refuses a malformed bolt.md with exit 3 naming the bolt"], epoch: 2 }
  "f-9bf554f392b6": { tests: ["integrations/specsmd/src/run/scheduler/properties-findings.test.ts::next invariant properties > f-9bf554f392b6 bolt-dag-plan#AC-6 integrated bolts are never ready, open runs are running and a blocked status is a reason", "integrations/specsmd/src/run/scheduler/properties-findings.test.ts::next invariant properties > f-9bf554f392b6 execution-limits#EC-3 a zero memory threshold never gives a memory reason or note", "integrations/specsmd/src/run/scheduler/properties-findings.test.ts::next invariant properties > f-9bf554f392b6 execution-limits#AC-4 ready fits the free slots and overlaps no ready, running or started bolt for any run history", "integrations/specsmd/src/run/scheduler/properties-findings.test.ts::overlap invariant properties > f-9bf554f392b6 owned-paths-overlap#AC-6 the bolt directory and the shared unit directory are never compared"], epoch: 2 }
  "f-16ce92ee9bae": { tests: ["integrations/specsmd/src/run/scheduler/cleanup-findings.test.ts::cleanup of a dirty worktree > f-16ce92ee9bae loop-state-resume#AC-6 the merged branch of a dirty worktree is listed as kept"], epoch: 2 }
  "f-bf199204b733": { tests: ["integrations/specsmd/src/run/scheduler/ports-round3.test.ts::branchDelete of a branch that is checked out > f-bf199204b733 loop-state-resume#AC-5 a merged bolt branch checked out in a linked worktree is refused and kept", "integrations/specsmd/src/run/scheduler/ports-round3.test.ts::branchDelete of a branch that is checked out > f-bf199204b733 loop-state-resume#AC-5 a merged bolt branch checked out in the main work tree is refused and kept", "integrations/specsmd/src/run/scheduler/cleanup-round3.test.ts::cleanup of a merged bolt branch that is still checked out > f-bf199204b733 loop-state-resume#AC-5 a merged bolt branch checked out in a worktree recorded with a trailing slash is not deleted from under it", "integrations/specsmd/src/run/scheduler/cleanup-round3.test.ts::cleanup of a merged bolt branch that is still checked out > f-bf199204b733 loop-state-resume#AC-5 a merged bolt branch checked out in the main work tree is kept and listed"], epoch: 3 }
  "f-c7cf79d54458": { tests: ["integrations/specsmd/src/run/scheduler/ports-round3.test.ts::branchDelete of a branch that is checked out > f-c7cf79d54458 loop-state-resume#AC-5 a merged bolt branch checked out in a moved worktree is refused and kept", "integrations/specsmd/src/run/scheduler/cleanup-round3.test.ts::cleanup of a merged bolt branch that is still checked out > f-c7cf79d54458 loop-state-resume#AC-5 a merged bolt branch checked out in a moved worktree is not deleted from under it"], epoch: 3 }
  "f-466b481e618d": { tests: ["integrations/specsmd/src/run/scheduler/admit-round3.test.ts::start of a bolt whose failed run was cleaned > f-466b481e618d loop-state-resume#AC-6 a bolt that is not integrated and whose only run is cleaned is admitted like in next", "integrations/specsmd/src/run/scheduler/admit-round3.test.ts::start of a bolt whose failed run was cleaned > f-466b481e618d loop-state-resume#AC-6 a bolt that is not integrated and whose two runs are cleaned is admitted like in next", "integrations/specsmd/src/run/scheduler/admit-round3.test.ts::start of a bolt whose failed run was cleaned > f-466b481e618d loop-state-resume#AC-6 a failed bolt cleaned by cleanup is ready in next and admitted by start"], epoch: 3 }
  "f-4bd07b90e4fb": { tests: ["integrations/specsmd/src/run/scheduler/cleanup-round3.test.ts::cleanup when the stop of an Orca worker fails > f-4bd07b90e4fb loop-state-resume#AC-5 a worker that Orca reports dead is not kept when its stop fails and the bolt is cleaned", "integrations/specsmd/src/run/scheduler/cleanup-round3.test.ts::cleanup when the stop of an Orca worker fails > f-4bd07b90e4fb loop-state-resume#AC-6 a worker whose stop fails while Orca reports it alive is kept with a reason other than running and stopped again by the next cleanup", "integrations/specsmd/src/run/scheduler/cleanup-round3.test.ts::cleanup when the stop of an Orca worker fails > f-4bd07b90e4fb loop-state-resume#AC-6 a worker whose stop fails while Orca reports it unknown is kept with a reason other than running and stopped again by the next cleanup"], epoch: 3 }
  "f-07ec77d0bd32": { tests: ["integrations/specsmd/src/run/scheduler/cleanup-round4.test.ts::cleanup of a bolt whose Orca worker could not be stopped > f-07ec77d0bd32 loop-state-resume#AC-5 a worker whose stop fails while Orca reports it alive keeps its worktree and branch as worker-alive", "integrations/specsmd/src/run/scheduler/cleanup-round4.test.ts::cleanup of a bolt whose Orca worker could not be stopped > f-07ec77d0bd32 loop-state-resume#AC-5 a worker whose stop fails while Orca reports it unknown keeps its worktree and branch as worker-alive", "integrations/specsmd/src/run/scheduler/cleanup-round4.test.ts::cleanup of a bolt whose Orca worker could not be stopped > f-07ec77d0bd32 loop-state-resume#AC-5 a later cleanup that stops the worker removes the held worktree and branch", "integrations/specsmd/src/run/scheduler/cleanup-round4.test.ts::cleanup of a bolt whose Orca worker could not be stopped > f-07ec77d0bd32 loop-state-resume#AC-5 a later cleanup after Orca reports the worker dead removes the held worktree and branch"], epoch: 4 }
  "f-dc4b67087288": { tests: ["integrations/specsmd/src/run/scheduler/cleanup-round4.test.ts::cleanup of a worker that could not be stopped next to other items > f-dc4b67087288 loop-state-resume#AC-5 the worktree and branch of a worker that could not be stopped while Orca is unreachable are kept in the same cleanup", "integrations/specsmd/src/run/scheduler/cleanup-round4.test.ts::cleanup of a worker that could not be stopped next to other items > f-dc4b67087288 loop-state-resume#AC-6 a worker that could not be stopped holds only its own bolt and the other bolt is cleaned"], epoch: 4 }
```

## Properties

- `owned-paths-overlap#AC-2`: a path matching both patterns implies `patternsOverlap` - `overlap.test.ts::owned-paths-overlap properties > owned-paths-overlap#AC-2 a path matching both patterns implies overlap`; generator: paths of 1-4 segments over `a b x c.ts d.md`, patterns that generalize the path per segment (`*`, `?x`, `*.ext`, `**`, braces) or free patterns over the same tokens
- `owned-paths-overlap#AC-1`: symmetry - `overlap.test.ts::owned-paths-overlap properties > owned-paths-overlap#AC-1 overlap is symmetric`; generator: free patterns of 1-4 tokens
- `bolt-dag-plan#AC-7`: byte-identical `plan` and `next` output - `next.test.ts::bolt-dag-plan properties > bolt-dag-plan#AC-7 plan and next print the same bytes on repeated runs`; generator: 1-6 bolts, `requires` to lower indices, one owned pattern from a fixed pool, random running runs
- `bolt-dag-plan#AC-1`: edges from lower to higher wave, one wave per bolt, sorted waves - `dag-plan.test.ts::bolt-dag-plan properties > bolt-dag-plan#AC-1 every edge goes from a lower to a higher wave and each bolt is in one wave`; generator: 1-8 in-memory nodes, `requires` to lower and `enables` to higher indices
- `execution-limits#AC-4`: `ready` at most `max_parallel_bolts - running`, no overlap within ready or with running - `next.test.ts::execution-limits properties > execution-limits#AC-4 ready respects max_parallel_bolts and never overlaps ready or running bolts`; generator: 1-7 nodes with 1-2 patterns from a pool with a known overlap relation (independent oracle), random running subset, limit 1-6
- `loop-state-resume#AC-1`: any write sequence keeps one entry per run in call order and validates against the schema - `state.test.ts::loop-state-resume schema > loop-state-resume#AC-1 any sequence of writes keeps one entry per run in call order and matches the schema`; generator: 1-10 operations (record, handle, finish, fail) over three bolts, normalized to valid transitions by a model
- `bolt-dag-plan#AC-6` (f-9bf554f392b6): integrated bolts never ready, open runs exactly `running`, a blocked bolt without run carries `status:blocked` - `properties-findings.test.ts::next invariant properties > f-9bf554f392b6 bolt-dag-plan#AC-6 integrated bolts are never ready, open runs are running and a blocked status is a reason`; generator: 1-7 nodes with status, integration flag and latest run (none, open, finished, failed, cleaned), limit 1-6, threshold 0 or 4096, free memory or unknown
- `execution-limits#EC-3` (f-9bf554f392b6): with threshold 0 no reason or note starts with `memory` - `properties-findings.test.ts::next invariant properties > f-9bf554f392b6 execution-limits#EC-3 a zero memory threshold never gives a memory reason or note`; generator: as above with any free memory
- `execution-limits#AC-4` (f-9bf554f392b6): `ready` at most `max_parallel_bolts - running` and no overlap within ready or with a started, not integrated bolt for any run history - `properties-findings.test.ts::next invariant properties > f-9bf554f392b6 execution-limits#AC-4 ready fits the free slots and overlaps no ready, running or started bolt for any run history`; generator: as above, independent overlap oracle
- `owned-paths-overlap#AC-6` (f-9bf554f392b6): implicit bolt and unit directory patterns never change or appear in the overlap result - `properties-findings.test.ts::overlap invariant properties > f-9bf554f392b6 owned-paths-overlap#AC-6 the bolt directory and the shared unit directory are never compared`; generator: 1-5 patterns per bolt mixing declared patterns (including `memory-bank/**`) and spellings of the own bolt directory and the unit directory, independent oracle

## Manual Criteria

- `execution-limits#EC-5`: the `bolt.md` `verification:` override of `max_parallel_refuters` is gate behaviour that this bolt does not change (seam 4); checked at CP-C against the unchanged gate configuration
- `loop-state-resume#AC-8`: `.gitignore` belongs to bolt-execution-runner-44ef99e2; checked with `git check-ignore memory-bank/intents/<intent>/run-state.json` on the integrated topic branch at CP-C
- `execution-limits#AC-1` (part): `src/schema/execution.schema.json` is runner-owned (seam 2); checked on the integrated result at CP-C
- `execution-limits#AC-2` (part): the bilingual defaults comment block of `memory-bank/execution.yaml` is runner-owned (seam 2); checked on the integrated result at CP-C
- `execution-limits#AC-6` (part): gate-side wiring of `resolveRefuters` and the warning output is deferred (seam 4); CP-C residual
- `execution-limits#AC-7` (part, no separate entry): reporting the wait in the gate output is deferred with the gate wiring (seam 4); the library returns `waited`/`waitMs`

## Extensions

Repro tests of the confirmed findings of review round 1, locked at epoch 2. The property tests of `f-9bf554f392b6` add
missing coverage for invariants that the current code may already satisfy; when they pass, the finding is recorded as
`not-reproduced`.

- `f-7958eb2fbac3` (epoch 2): state runs git in a worktree path taken unvalidated from run-state.json - `integrations/specsmd/src/run/scheduler/state-findings.test.ts::state reads git only in registered worktrees > f-7958eb2fbac3 loop-state-resume#AC-2 a recorded worktree that is not registered in git worktree list gets no git query`
- `f-6e776c0e3d47` (epoch 2): Resumed lost run stays open and is reported lost forever - `integrations/specsmd/src/run/scheduler/state-findings.test.ts::state after a resume > f-6e776c0e3d47 loop-state-resume#AC-4 a resumed run closes the run it resumes once the resumed run finished`, `integrations/specsmd/src/run/scheduler/state-findings.test.ts::state after a resume > f-6e776c0e3d47 loop-state-resume#AC-4 runs marked cleaned after a resume are not reported lost`
- `f-9c93b479b927` (epoch 2): A resumed run stays open and is reported lost with a resume hint forever - `integrations/specsmd/src/run/scheduler/state-findings.test.ts::state after a resume > f-9c93b479b927 loop-state-resume#AC-3 a run resumed on an alive Orca worker leaves no lost run and no resume hint`
- `f-364e909fd077` (epoch 2): admitStart lets a failed bolt take the free slot or block by overlap - `integrations/specsmd/src/run/scheduler/admit-findings.test.ts::start next to a failed bolt > f-364e909fd077 execution-limits#AC-4 a bolt whose latest run failed does not take the free slot of a start`, `integrations/specsmd/src/run/scheduler/admit-findings.test.ts::start next to a failed bolt > f-364e909fd077 owned-paths-overlap#AC-4 a bolt whose latest run failed does not block an overlapping start`
- `f-11032a68b8d1` (epoch 2): One failing Orca worker stop aborts the cleanup of every bolt - `integrations/specsmd/src/run/scheduler/cleanup-findings.test.ts::cleanup with a failing Orca worker stop > f-11032a68b8d1 loop-state-resume#AC-6 a failing stop of an already stopped worker does not abort the cleanup of another bolt`, `integrations/specsmd/src/run/scheduler/cleanup-findings.test.ts::cleanup with a failing Orca worker stop > f-11032a68b8d1 loop-state-resume#AC-6 a worker that cannot be stopped is kept and the other bolt is cleaned`
- `f-9757cbdc44e8` (epoch 2): Cleanup checks merge into the topic branch but git branch -d checks HEAD - `integrations/specsmd/src/run/scheduler/cleanup-findings.test.ts::cleanup when the main work tree is not on the topic branch > f-9757cbdc44e8 loop-state-resume#AC-5 merged bolt branches are deleted when the main work tree is on another branch`
- `f-c8bb75cdbbe3` (epoch 2): Unreadable bolt.md of the intent is skipped silently by readIntentBolts - `integrations/specsmd/src/run/scheduler/dag-plan-findings.test.ts::unreadable bolt.md of the intent > f-c8bb75cdbbe3 bolt-dag-plan#AC-5 plan refuses a malformed bolt.md with exit 3 naming the bolt`, `integrations/specsmd/src/run/scheduler/dag-plan-findings.test.ts::unreadable bolt.md of the intent > f-c8bb75cdbbe3 bolt-dag-plan#AC-5 next refuses a malformed bolt.md with exit 3 naming the bolt`
- `f-9bf554f392b6` (epoch 2): Invariant criteria of next and overlap have no property test (not-reproduced expected: missing property tests) - `integrations/specsmd/src/run/scheduler/properties-findings.test.ts::next invariant properties > f-9bf554f392b6 bolt-dag-plan#AC-6 integrated bolts are never ready, open runs are running and a blocked status is a reason`, `integrations/specsmd/src/run/scheduler/properties-findings.test.ts::next invariant properties > f-9bf554f392b6 execution-limits#EC-3 a zero memory threshold never gives a memory reason or note`, `integrations/specsmd/src/run/scheduler/properties-findings.test.ts::next invariant properties > f-9bf554f392b6 execution-limits#AC-4 ready fits the free slots and overlaps no ready, running or started bolt for any run history`, `integrations/specsmd/src/run/scheduler/properties-findings.test.ts::overlap invariant properties > f-9bf554f392b6 owned-paths-overlap#AC-6 the bolt directory and the shared unit directory are never compared`
- `f-16ce92ee9bae` (epoch 2): Cleanup silently keeps the merged branch of a dirty worktree - `integrations/specsmd/src/run/scheduler/cleanup-findings.test.ts::cleanup of a dirty worktree > f-16ce92ee9bae loop-state-resume#AC-6 the merged branch of a dirty worktree is listed as kept`

Repro tests of the confirmed findings of review round 2 (fix round 3), locked at epoch 3, in the new files
`ports-round3.test.ts`, `cleanup-round3.test.ts` and `admit-round3.test.ts`; locked files are unchanged.

Reading chosen for `f-4bd07b90e4fb`: the story edge case "`cleanup` on an intent with a running bolt -> reason
`running`" covers runs without `ended` only (locked tests `loop-state-resume#EC-5`). For an ended run whose worker stop
fails, AC-6 applies (the item is kept with its reason, the other items are removed, exit 3) and AC-5 / the edge case
"worktree removed by hand -> already absent, not an error" give the dead case: a worker that `orcaWorker` reports
`dead` counts as already stopped (listed in `absent`, the bolt is cleaned, exit 0); a worker reported `alive` or
`unknown` is kept with a reason that is not `running`, `unmerged` or `dirty` (the run ended, the branch is merged, the
worktree is clean; the name of the new reason is left to the implementation), the run stays `finished`, and the next
cleanup tries the stop again. The tests do not prescribe whether the worktree and branch of a kept worker are removed.

Reading chosen for `f-bf199204b733` / `f-c7cf79d54458`: the port `branchDelete` refuses a merged branch that is
checked out in any work tree (the guard of `git branch -d`). The cleanup tests for a moved worktree and a recorded path
with a trailing slash assert the invariant only: no registered worktree is left on a deleted branch, and `kept` /
`removed` / exit code / run status agree with whether `bolt/<id>` still exists, so either removing the worktree found
on `bolt/<id>` or keeping the branch satisfies them. For the main work tree on `bolt/<id>` the branch is kept and
listed, exit 3. Binding the delete to the checked tip (the race between the merge check and `update-ref`) has no
deterministic test and is not covered.

- `f-bf199204b733` (epoch 3): branchDelete drops the checked-out guard of git branch -d - `integrations/specsmd/src/run/scheduler/ports-round3.test.ts::branchDelete of a branch that is checked out > f-bf199204b733 loop-state-resume#AC-5 a merged bolt branch checked out in a linked worktree is refused and kept`, `integrations/specsmd/src/run/scheduler/ports-round3.test.ts::branchDelete of a branch that is checked out > f-bf199204b733 loop-state-resume#AC-5 a merged bolt branch checked out in the main work tree is refused and kept`, `integrations/specsmd/src/run/scheduler/cleanup-round3.test.ts::cleanup of a merged bolt branch that is still checked out > f-bf199204b733 loop-state-resume#AC-5 a merged bolt branch checked out in a worktree recorded with a trailing slash is not deleted from under it`, `integrations/specsmd/src/run/scheduler/cleanup-round3.test.ts::cleanup of a merged bolt branch that is still checked out > f-bf199204b733 loop-state-resume#AC-5 a merged bolt branch checked out in the main work tree is kept and listed`
- `f-c7cf79d54458` (epoch 3): branchDelete via update-ref deletes a bolt branch still checked out in a worktree - `integrations/specsmd/src/run/scheduler/ports-round3.test.ts::branchDelete of a branch that is checked out > f-c7cf79d54458 loop-state-resume#AC-5 a merged bolt branch checked out in a moved worktree is refused and kept`, `integrations/specsmd/src/run/scheduler/cleanup-round3.test.ts::cleanup of a merged bolt branch that is still checked out > f-c7cf79d54458 loop-state-resume#AC-5 a merged bolt branch checked out in a moved worktree is not deleted from under it`
- `f-466b481e618d` (epoch 3): A bolt whose failed run was cleaned can never be started again - `integrations/specsmd/src/run/scheduler/admit-round3.test.ts::start of a bolt whose failed run was cleaned > f-466b481e618d loop-state-resume#AC-6 a bolt that is not integrated and whose only run is cleaned is admitted like in next`, `integrations/specsmd/src/run/scheduler/admit-round3.test.ts::start of a bolt whose failed run was cleaned > f-466b481e618d loop-state-resume#AC-6 a bolt that is not integrated and whose two runs are cleaned is admitted like in next`, `integrations/specsmd/src/run/scheduler/admit-round3.test.ts::start of a bolt whose failed run was cleaned > f-466b481e618d loop-state-resume#AC-6 a failed bolt cleaned by cleanup is ready in next and admitted by start`
- `f-4bd07b90e4fb` (epoch 3): Failed worker stop is swallowed as 'running' and blocks the bolt forever - `integrations/specsmd/src/run/scheduler/cleanup-round3.test.ts::cleanup when the stop of an Orca worker fails > f-4bd07b90e4fb loop-state-resume#AC-5 a worker that Orca reports dead is not kept when its stop fails and the bolt is cleaned`, `integrations/specsmd/src/run/scheduler/cleanup-round3.test.ts::cleanup when the stop of an Orca worker fails > f-4bd07b90e4fb loop-state-resume#AC-6 a worker whose stop fails while Orca reports it alive is kept with a reason other than running and stopped again by the next cleanup`, `integrations/specsmd/src/run/scheduler/cleanup-round3.test.ts::cleanup when the stop of an Orca worker fails > f-4bd07b90e4fb loop-state-resume#AC-6 a worker whose stop fails while Orca reports it unknown is kept with a reason other than running and stopped again by the next cleanup`

Repro tests of the findings of review round 3 (fix round 4), locked at epoch 4, in the new file
`cleanup-round4.test.ts`; locked files are unchanged.

Reading chosen for `f-07ec77d0bd32` / `f-dc4b67087288` (narrows the epoch-3 note that the tests do not prescribe the
fate of the worktree and branch of a kept worker): AC-5 orders the stop of the Orca worker before `git worktree remove`
and the story practice is "release the worker, then remove the worktree". A worker whose stop fails while Orca reports
it `alive` or `unknown` (also when `orcaWorker` itself fails) may still use its worktree, so cleanup removes neither the
worktree nor `bolt/<id>` of that bolt: the worker, the worktree and the branch are listed in `kept` with the reason
`worker-alive`, nothing of the bolt is removed, the run stays `finished`, exit 3. The other bolts are cleaned as usual
(AC-6). A later cleanup that stops the worker, or finds it `dead`, removes the worktree and the branch and marks the run
`cleaned`, exit 0.

- `f-07ec77d0bd32` (epoch 4): Worker kept as worker-alive does not hold its worktree and branch - `integrations/specsmd/src/run/scheduler/cleanup-round4.test.ts::cleanup of a bolt whose Orca worker could not be stopped > f-07ec77d0bd32 loop-state-resume#AC-5 a worker whose stop fails while Orca reports it alive keeps its worktree and branch as worker-alive`, `integrations/specsmd/src/run/scheduler/cleanup-round4.test.ts::cleanup of a bolt whose Orca worker could not be stopped > f-07ec77d0bd32 loop-state-resume#AC-5 a worker whose stop fails while Orca reports it unknown keeps its worktree and branch as worker-alive`, `integrations/specsmd/src/run/scheduler/cleanup-round4.test.ts::cleanup of a bolt whose Orca worker could not be stopped > f-07ec77d0bd32 loop-state-resume#AC-5 a later cleanup that stops the worker removes the held worktree and branch`, `integrations/specsmd/src/run/scheduler/cleanup-round4.test.ts::cleanup of a bolt whose Orca worker could not be stopped > f-07ec77d0bd32 loop-state-resume#AC-5 a later cleanup after Orca reports the worker dead removes the held worktree and branch`
- `f-dc4b67087288` (epoch 4): Worktree of a worker kept as worker-alive is removed in the same cleanup - `integrations/specsmd/src/run/scheduler/cleanup-round4.test.ts::cleanup of a worker that could not be stopped next to other items > f-dc4b67087288 loop-state-resume#AC-5 the worktree and branch of a worker that could not be stopped while Orca is unreachable are kept in the same cleanup`, `integrations/specsmd/src/run/scheduler/cleanup-round4.test.ts::cleanup of a worker that could not be stopped next to other items > f-dc4b67087288 loop-state-resume#AC-6 a worker that could not be stopped holds only its own bolt and the other bolt is cleaned`
