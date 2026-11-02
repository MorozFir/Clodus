---
stage: test
bolt: verification-gate-limits-93c27685
created: 2026-11-03T10:00:00Z
---

# Test Plan - verification-gate

## Summary

Two test files, 24 tests, two of them property tests (fast-check). Tests are grouped by criterion in `describe`
blocks; families of cases are case tables inside one test. Tests that drive existing call sites (`runTestCommand`,
`runStep`, `runRedGate`, `loadEffectiveConfig`) fail on the current code by assertion; tests of the new interfaces fail
with `NotImplementedError` of the two declared stubs. Test commands are a node probe script
(`integrations/specsmd/testdata/verification-gate-limits-93c27685/probe.mjs`) that records its start, end, extra argv
and the pid of every slot lock it sees halfway through its run; repositories and worktrees are temporary (`makeRepo`).
stderr is captured through spies on `process.stderr.write`, `console.error` and `console.warn`.

## Tests

- `src/gate/tests/test-run-limits.test.ts` - two worktrees with `max_parallel_runs: 1` run disjointly under slot 0 of
  the common git directory and the wait is logged; with 2 slots both run at once holding both slots; the red gate and
  the coverage step (`testRun: true`) run under the lock; `withGateTestRun` value / no-wait result; a lock timeout is
  exit 5; property of at most n concurrent runs (`gate-test-run-limits#AC-1`). `loadRunLimits` values and defaults,
  invalid file exit 5, `withWorkers` case table (vitest gets `--maxWorkers=<n>`, profile worker options and Go
  commands unchanged), `runTestCommand` argv and the coverage step argv carry `--maxWorkers` (`#AC-2`). A dead-pid slot
  lock is reclaimed by a run that proceeds and logs `test-run lock <path> reclaimed (holder pid <n> is not running)`;
  `reclaimedSlots` reports dead and unreadable records without touching files and ignores a live holder;
  `withGateTestRun` returns the reclaimed slot (`#AC-3`).
- `src/gate/tests/refuter-precedence.test.ts` - `resolveGateRefuters` case table of value and source
  (execution.yaml > bolt > project > 4), `loadEffectiveConfig` sets `loop.max_parallel_refuters` and prints
  `max_parallel_refuters: <n> (<source>)`, property of the precedence (`refuter-limit-precedence#AC-1`); warning case
  table with the file that sets the conflicting value, the warning printed once for repeated loads, none for equal
  values (`#AC-2`).

## Stubs

- `integrations/specsmd/src/gate/tests/test-run-limits.ts` - `RunLimits`, `ReclaimedSlot`, `GateTestRunOptions`,
  `GateTestRunResult`, `loadRunLimits`, `withWorkers`, `reclaimedSlots`, `withGateTestRun`; every body raises
  `NotImplementedError` (from `go-subtests.ts`).
- `integrations/specsmd/src/gate/tests/refuter-precedence.ts` - `RefuterSetting`, `GateRefutersInput`, `GateRefuters`
  (`value`, `source` = repository-relative file whose value applies or `default`, `warnings`), `resolveGateRefuters`;
  raises `NotImplementedError`.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "gate-test-run-limits#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-1 test runs take the shared test-run lock > two concurrent runTestCommand calls from two worktrees with max_parallel_runs 1 never overlap and hold the slot of the git common directory"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-1 test runs take the shared test-run lock > with max_parallel_runs 2 two concurrent runs execute at once, each while both slots are held"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-1 test runs take the shared test-run lock > the red gate runs its test command under the test-run lock"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-1 test runs take the shared test-run lock > the coverage step runs under the test-run lock when testRun is set"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-1 test runs take the shared test-run lock > withGateTestRun returns the value of the run without a wait when a slot is free"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-1 test runs take the shared test-run lock > a slot held past the lock timeout is a configuration error with exit 5"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-1 test runs take the shared test-run lock > property: for any max_parallel_runs n and any number of concurrent runs at most n run at the same time"
  "gate-test-run-limits#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-2 the worker limit reaches --maxWorkers > loadRunLimits reads tests.max_parallel_runs and tests.max_workers with the defaults 1 and 2"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-2 the worker limit reaches --maxWorkers > loadRunLimits rejects an invalid execution.yaml with exit 5"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-2 the worker limit reaches --maxWorkers > withWorkers appends --maxWorkers to a vitest command only, and keeps a worker option of the profile"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-2 the worker limit reaches --maxWorkers > runTestCommand passes --maxWorkers of execution.yaml to a vitest command and returns it in argv"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-2 the worker limit reaches --maxWorkers > the coverage step passes --maxWorkers of execution.yaml to a vitest command"
  "gate-test-run-limits#AC-3":
    tests:
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-3 a stale lock of a dead process is reclaimed and logged > a run reclaims the slot lock of a dead pid, proceeds under the lock and logs the path and the pid"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-3 a stale lock of a dead process is reclaimed and logged > reclaimedSlots reports a dead holder and an unreadable record and leaves the lock files unchanged"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-3 a stale lock of a dead process is reclaimed and logged > reclaimedSlots does not report a live holder or a free slot"
      - "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-3 a stale lock of a dead process is reclaimed and logged > withGateTestRun reports the reclaimed slot lock in its result"
  "refuter-limit-precedence#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/refuter-precedence.test.ts::refuter-limit-precedence#AC-1 the documented precedence applies and the effective value is shown > resolveGateRefuters gives execution.yaml over the bolt value over the project value over the default 4, with the source"
      - "integrations/specsmd/src/gate/tests/refuter-precedence.test.ts::refuter-limit-precedence#AC-1 the documented precedence applies and the effective value is shown > loadEffectiveConfig uses the execution.yaml value over the bolt override and prints the effective value with its source"
      - "integrations/specsmd/src/gate/tests/refuter-precedence.test.ts::refuter-limit-precedence#AC-1 the documented precedence applies and the effective value is shown > loadEffectiveConfig uses the bolt value over the project value when execution.yaml does not set the key"
      - "integrations/specsmd/src/gate/tests/refuter-precedence.test.ts::refuter-limit-precedence#AC-1 the documented precedence applies and the effective value is shown > loadEffectiveConfig uses the project value without a bolt value and the default 4 without any value"
      - "integrations/specsmd/src/gate/tests/refuter-precedence.test.ts::refuter-limit-precedence#AC-1 the documented precedence applies and the effective value is shown > property: for any values in execution.yaml, verification.yaml and the bolt override the effective value is execution.yaml, else bolt, else project, else 4"
  "refuter-limit-precedence#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/refuter-precedence.test.ts::refuter-limit-precedence#AC-2 a conflict prints the warning of execution-limits#AC-6 once > resolveGateRefuters warns when the verification value differs from execution.yaml, naming the file that sets it"
      - "integrations/specsmd/src/gate/tests/refuter-precedence.test.ts::refuter-limit-precedence#AC-2 a conflict prints the warning of execution-limits#AC-6 once > loadEffectiveConfig prints a conflict warning once for repeated loads"
      - "integrations/specsmd/src/gate/tests/refuter-precedence.test.ts::refuter-limit-precedence#AC-2 a conflict prints the warning of execution-limits#AC-6 once > loadEffectiveConfig prints no warning when the values are equal and shows the execution.yaml value"
properties:
  - { ref: "gate-test-run-limits#AC-1", test: "integrations/specsmd/src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-1 test runs take the shared test-run lock > property: for any max_parallel_runs n and any number of concurrent runs at most n run at the same time" }
  - { ref: "refuter-limit-precedence#AC-1", test: "integrations/specsmd/src/gate/tests/refuter-precedence.test.ts::refuter-limit-precedence#AC-1 the documented precedence applies and the effective value is shown > property: for any values in execution.yaml, verification.yaml and the bolt override the effective value is execution.yaml, else bolt, else project, else 4" }
extensions: {}
```

## Properties

- `gate-test-run-limits#AC-1`: for any `max_parallel_runs` n and any number of concurrent gate test runs, at most n runs
  execute at the same time - `src/gate/tests/test-run-limits.test.ts::gate-test-run-limits#AC-1 test runs take the shared test-run lock > property: for any max_parallel_runs n and any number of concurrent runs at most n run at the same time`;
  generator: n in 1..3, runs in 1..5, 15 runs; each run of `withGateTestRun` counts the active runs.
- `refuter-limit-precedence#AC-1`: the effective value equals `execution.yaml` when it sets the key, else the bolt
  value, else the project value, else 4 - `src/gate/tests/refuter-precedence.test.ts::refuter-limit-precedence#AC-1 the documented precedence applies and the effective value is shown > property: for any values in execution.yaml, verification.yaml and the bolt override the effective value is execution.yaml, else bolt, else project, else 4`;
  generator: each of the three values absent or an integer 1..16 (`execution.yaml` present without the key when
  absent), 40 runs.

## Manual Criteria

None.

## Extensions

None.

- Amendment (conflict `c-a98d66812d86`, resolved test-wrong): removed three unnecessary type assertions flagged by
  `@typescript-eslint/no-unnecessary-type-assertion` (stderr spy `mockImplementation` cast in
  `test-run-limits.test.ts` and `refuter-precedence.test.ts`, `child.pid as number` in `test-run-limits.test.ts`);
  test names, behaviour and assertions unchanged.
