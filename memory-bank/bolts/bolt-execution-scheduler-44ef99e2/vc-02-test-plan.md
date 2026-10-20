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
extensions: {}
```

## Properties

- `owned-paths-overlap#AC-2`: a path matching both patterns implies `patternsOverlap` - `overlap.test.ts::owned-paths-overlap properties > owned-paths-overlap#AC-2 a path matching both patterns implies overlap`; generator: paths of 1-4 segments over `a b x c.ts d.md`, patterns that generalize the path per segment (`*`, `?x`, `*.ext`, `**`, braces) or free patterns over the same tokens
- `owned-paths-overlap#AC-1`: symmetry - `overlap.test.ts::owned-paths-overlap properties > owned-paths-overlap#AC-1 overlap is symmetric`; generator: free patterns of 1-4 tokens
- `bolt-dag-plan#AC-7`: byte-identical `plan` and `next` output - `next.test.ts::bolt-dag-plan properties > bolt-dag-plan#AC-7 plan and next print the same bytes on repeated runs`; generator: 1-6 bolts, `requires` to lower indices, one owned pattern from a fixed pool, random running runs
- `bolt-dag-plan#AC-1`: edges from lower to higher wave, one wave per bolt, sorted waves - `dag-plan.test.ts::bolt-dag-plan properties > bolt-dag-plan#AC-1 every edge goes from a lower to a higher wave and each bolt is in one wave`; generator: 1-8 in-memory nodes, `requires` to lower and `enables` to higher indices
- `execution-limits#AC-4`: `ready` at most `max_parallel_bolts - running`, no overlap within ready or with running - `next.test.ts::execution-limits properties > execution-limits#AC-4 ready respects max_parallel_bolts and never overlaps ready or running bolts`; generator: 1-7 nodes with 1-2 patterns from a pool with a known overlap relation (independent oracle), random running subset, limit 1-6
- `loop-state-resume#AC-1`: any write sequence keeps one entry per run in call order and validates against the schema - `state.test.ts::loop-state-resume schema > loop-state-resume#AC-1 any sequence of writes keeps one entry per run in call order and matches the schema`; generator: 1-10 operations (record, handle, finish, fail) over three bolts, normalized to valid transitions by a model

## Manual Criteria

- `execution-limits#EC-5`: the `bolt.md` `verification:` override of `max_parallel_refuters` is gate behaviour that this bolt does not change (seam 4); checked at CP-C against the unchanged gate configuration
- `loop-state-resume#AC-8`: `.gitignore` belongs to bolt-execution-runner-44ef99e2; checked with `git check-ignore memory-bank/intents/<intent>/run-state.json` on the integrated topic branch at CP-C
- `execution-limits#AC-1` (part): `src/schema/execution.schema.json` is runner-owned (seam 2); checked on the integrated result at CP-C
- `execution-limits#AC-2` (part): the bilingual defaults comment block of `memory-bank/execution.yaml` is runner-owned (seam 2); checked on the integrated result at CP-C
- `execution-limits#AC-6` (part): gate-side wiring of `resolveRefuters` and the warning output is deferred (seam 4); CP-C residual
- `execution-limits#AC-7` (part, no separate entry): reporting the wait in the gate output is deferred with the gate wiring (seam 4); the library returns `waited`/`waitMs`

## Extensions

None yet.
