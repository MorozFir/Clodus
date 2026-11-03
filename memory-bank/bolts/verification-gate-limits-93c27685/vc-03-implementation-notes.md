---
stage: implement
bolt: verification-gate-limits-93c27685
created: 2026-11-03T11:00:00Z
---

# Implementation Notes - verification-gate

## Summary

Test runs of the gate (`runTestCommand`, and `runStep` for the coverage step) now run under a slot of the shared
test-run lock of the git common directory and carry `--maxWorkers` from `memory-bank/execution.yaml`. The gate
configuration loader resolves `max_parallel_refuters` with the precedence execution.yaml, bolt override, project
file, default 4, prints the effective value with its source, and prints each conflict warning once per process. The
two stub modules are implemented; the 24 locked tests of the bolt pass.

## Files Changed

- [x] `integrations/specsmd/src/gate/tests/test-run-limits.ts` - `loadRunLimits` (reads the two test keys through `loadExecutionSettings`), `withWorkers` (appends the worker argument to a command that runs vitest and has no worker option of its own), `reclaimedSlots` (read-only detection of slot locks with a dead or unreadable holder), `withGateTestRun` (resolves the git common directory, logs reclaimed locks, takes a slot through `withTestRunLock`, logs a wait, maps a lock timeout to `ConfigError`, exit 5).
- [x] `integrations/specsmd/src/gate/tests/refuter-precedence.ts` - `resolveGateRefuters`: bolt value replaces project value, then `resolveRefuters` applies `execution.yaml`; returns value, source file (or `default`) and warnings.
- [x] `integrations/specsmd/src/gate/tests/run-tests.ts` - `runTestCommand` runs the former body under `withGateTestRun`; the expanded argv passes through `withWorkers` and is returned in `TestRun.argv`.
- [x] `integrations/specsmd/src/gate/tests/run-step.ts` - new option `testRun`; with it `runStep` runs under `withGateTestRun` and applies `withWorkers`; without it the behavior is unchanged.
- [x] `integrations/specsmd/src/gate/tests/green.ts` - the coverage step passes `testRun: true`.
- [x] `integrations/specsmd/src/gate/tests/config.ts` - `loadEffectiveConfig` reads the raw project and bolt values, calls `resolveGateRefuters`, sets `loop.max_parallel_refuters` of the returned config, prints `max_parallel_refuters: <n> (<source>)` on stderr and each warning once per process (module-level set).

## Decisions

- **Outside a git repository** `withGateTestRun` runs the function without a lock (no shared lock domain exists); alternatives (failing, a lock under `cwd`) would break gate runs in plain directories or serialize nothing.
- **Vitest detection** matches an argument whose basename is `vitest` or `vitest.<js|mjs|cjs>`; options `--maxWorkers`, `--max-workers` and `--poolOptions*` of the profile win over the limit.
- **Reclaim log** is produced by a read-only check before the slot is taken, as the plan decides; an unreadable record is logged without a pid.
- **Bolt value forms** `verification.loop.max_parallel_refuters` and flat `verification.max_parallel_refuters` are both read; the `loop` form wins, as in the override merge.
- **Re-entrant lock** (green attempts 1-5 timed out in nested unit-test runs): the holder of a slot exports `AIDLC_TEST_RUN_SLOT=<holder pid>:<common dir>` to the processes it starts (`withGateTestRun` passes it to the callback, which hands it to `exec`). A nested `withGateTestRun` takes no slot when the marker names the same common directory and a live holder pid; a marker of another repository or of a dead holder is ignored, so the lock tests in temporary repositories still take the lock. `--maxWorkers` injection is unchanged.
- **Project file name** in the source and warning is the path relative to the working root (`memory-bank/verification.yaml` by default).

## Deviations

- The extended argv of the coverage step is not added to the step `command` recorded by `green.ts`: `StepRun` has no argv field and the recorded command stays the profile command. The worker argument is applied to the executed argv.
- The `--maxWorkers` argument is built through `testWorkersArg` from an `ExecutionLimits` value filled with neutral values for the keys it does not read.

## Conflicts Raised

None

## Green Gate

- Last green report: not yet run for this attempt (the coordinator runs the gate)
- Attempts in this round: 1

## Dependencies Added

None

## Developer Notes

`loadEffectiveConfig` writes to stderr on every call; the warning text is deduplicated per process, the value line is not.
