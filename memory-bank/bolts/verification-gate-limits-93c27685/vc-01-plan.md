---
stage: plan
bolt: verification-gate-limits-93c27685
created: 2026-11-03T09:00:00Z
---

# Plan - verification-gate

## Objective

Make the test runs of `aidlc-gate` (red, green, stability re-runs, coverage) take the shared test-run lock and the
worker limit of `memory-bank/execution.yaml`, and make the gate configuration loader apply the precedence of
`execution.yaml` over `max_parallel_refuters` of `verification.yaml` / the bolt override. Stories:
`gate-test-run-limits`, `refuter-limit-precedence` (FR-5 of `parallelisation-followups-93c27685`).

## Triage against the code of the topic branch

- `src/gate/tests/run-tests.ts` (`runTestCommand`) runs the profile `test` / `test_selected` command; callers are
  `red.ts`, `green.ts` (full run and stability re-runs) and `go-subtests.ts`. `src/gate/tests/run-step.ts` (`runStep`)
  runs `build`, `typecheck`, `lint`, `coverage`, `mutation` and `list`. None takes `withTestRunLock` or
  `testWorkersArg`; both exist only in `src/run/scheduler/test-lock.ts`.
- `withTestRunLock(commonDir, { maxParallelRuns }, fn)` reports `waited` / `waitMs`; `withLock` of `src/shared/fs-atomic.ts`
  silently replaces a lock whose pid is dead, so a reclaim is not visible to the caller.
- `resolveRefuters` (`src/run/scheduler/limits.ts`) implements the precedence and the warning text but is used only by
  the scheduler. `loadEffectiveConfig` (`src/gate/tests/config.ts`) merges `verification.yaml` with the bolt override;
  `loop.max_parallel_refuters` there is always set (default 4), so "set in the file" cannot be read from the merged value.
- `execution.yaml` keys `tests.max_parallel_runs` and `tests.max_workers` are read by `loadExecutionSettings`
  (`src/run/execution-config.ts`, owned); `given` tells which keys the file sets.
- `src/run/scheduler/**` and `src/shared/**` are outside `owned_paths`; the gate imports them and does not change them.
  The reclaim log is therefore produced on the gate side (see design decision 4).

## Criteria

### gate-test-run-limits

- `gate-test-run-limits#AC-1`: **Given** two gates running concurrently, **When** both start a test run, **Then** the runs acquire `withTestRunLock` and proceed within the configured slots
- `gate-test-run-limits#AC-2`: **Given** the configured worker limit, **When** a run starts, **Then** `--maxWorkers` carries it
- `gate-test-run-limits#AC-3`: **Given** a stale lock of a dead process, **When** a run starts, **Then** the lock is reclaimed and the reclaim is logged
- Edge cases: `none`

### refuter-limit-precedence

- `refuter-limit-precedence#AC-1`: **Given** `execution.yaml` and a bolt-level `verification.max_parallel_refuters`, **When** the gate config is loaded, **Then** the documented precedence applies and the effective value is shown
- `refuter-limit-precedence#AC-2`: **Given** values that conflict, **When** loaded, **Then** the warning of `execution-limits#AC-6` is printed once
- Edge cases: `none`

## Design decisions

1. **Limits source** (`test-run-limits.ts`, stub): `loadRunLimits(cwd)` reads `tests.max_parallel_runs` and
   `tests.max_workers` with `loadExecutionSettings(cwd)` (defaults 1 and 2 for a missing file; an invalid file is the
   `RunConfigError` of the loader, exit 5). `cwd` is the working root of the gate command (the worktree of the bolt,
   whose `memory-bank/execution.yaml` is the tracked copy).
2. **Lock** : `withGateTestRun(cwd, run)` resolves the git common directory with `git rev-parse --git-common-dir`
   (resolved against `cwd`) and runs `run` under `withTestRunLock(commonDir, { maxParallelRuns })`, so all worktrees of
   the repository share the slots. A wait is reported on stderr (`test run waited <ms> ms for a slot`). Applied in
   `runTestCommand` (all callers: red, green full run, stability re-runs, go subtests) and in `runStep` for the
   `coverage` step through a new option `testRun: true` (`build`, `typecheck`, `lint`, `mutation`, `list` stay outside the
   lock: they do not run the test suite). A lock timeout is a `LockTimeoutError` reported as a configuration failure
   (exit 5), not as a test failure.
3. **Worker limit**: `withWorkers(command, limits)` appends `--maxWorkers=<tests.max_workers>` (`testWorkersArg`) to a
   command whose argv contains `vitest` and no `--maxWorkers` / `--max-workers` / `--poolOptions` worker option of its own
   (an explicit option of the profile wins); Go commands are not changed (`-p` is not a worker count of the same kind).
   The extended argv is returned in `TestRun.argv` and in the step `command`.
4. **Stale lock reclaim log**: before taking a slot, `reclaimedSlots(commonDir, slots)` reads `<slot>/.lock` of every
   slot, and for a record whose pid is not alive (`isProcessAlive`) or whose content is unreadable records the path and
   pid; the run then proceeds through `withTestRunLock`, which replaces the lock, and the gate logs
   `test-run lock <path> reclaimed (holder pid <n> is not running)` on stderr and in the step `detail.reclaimed`.
   The detection is informational: the takeover itself stays in `withLock`. If a rule of the verifier requires the log
   to come from the lock library, the coordinator is asked for `src/run/scheduler/test-lock.ts` (`onReclaim`).
5. **Refuter precedence** (`refuter-precedence.ts`, stub): `resolveGateRefuters({ root, project, bolt })` takes the raw
   `loop.max_parallel_refuters` of `memory-bank/verification.yaml` (`project`) and of the bolt `verification:` override
   (`bolt`), the bolt value replacing the project value (bolt > project), then calls `resolveRefuters` with the loaded
   execution limits: `execution.yaml` wins when it sets the key, a differing verification value gives the warning
   (`max_parallel_refuters is <n> in memory-bank/execution.yaml and <m> in <file>; the value of ... is used`, file =
   the bolt file when the bolt sets it, else `memory-bank/verification.yaml`); without the key in `execution.yaml` the
   verification value applies, else the default 4.
6. **Loader wiring**: `loadEffectiveConfig` sets `loop.max_parallel_refuters` of the returned config to the effective
   value, prints one line `max_parallel_refuters: <n> (<source>)` and each warning once per process (module-level set
   keyed by the warning text) on stderr. The value reaches the snapshot at `aidlc-gate init`, as the other loop
   settings; `parseSnapshot` is unchanged, so a running bolt keeps its snapshot.

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (changes confined to `integrations/specsmd/src/gate/**` and
  `integrations/specsmd/src/run/execution-config.ts`)
- `test_globs`: profile defaults (`**/*.test.ts`, `testdata/**`, `**/test-helpers.*`, `test/**`, `vitest.config.*`);
  fixtures under `integrations/specsmd/testdata/verification-gate-limits-93c27685/**`
- `stub_files`: `integrations/specsmd/src/gate/tests/test-run-limits.ts`, `integrations/specsmd/src/gate/tests/refuter-precedence.ts`
- Public interfaces touched: `runTestCommand` / `runStep` options and results (`argv`, step `detail.reclaimed`),
  `loadEffectiveConfig` (effective `loop.max_parallel_refuters`, stderr lines), new `withGateTestRun`, `withWorkers`,
  `reclaimedSlots`, `resolveGateRefuters`

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `gate-test-run-limits#AC-1` | `src/gate/tests/test-run-limits.test.ts` :: two concurrent `runTestCommand` calls with `max_parallel_runs: 1` never overlap, with 2 slots both run at once; red and coverage runs take the lock | repro fails before the change |
| `gate-test-run-limits#AC-2` | `src/gate/tests/test-run-limits.test.ts` :: `--maxWorkers=<n>` in the argv of the test and coverage commands, absent for Go, not duplicated when the profile sets one | |
| `gate-test-run-limits#AC-3` | `src/gate/tests/test-run-limits.test.ts` :: a slot lock of a dead pid is reclaimed, the run proceeds and the reclaim is logged with path and pid; a live holder is not reported | |
| `refuter-limit-precedence#AC-1` | `src/gate/tests/refuter-precedence.test.ts` :: bolt > project, `execution.yaml` > both when set, defaults otherwise; the effective value and its source are printed by `loadEffectiveConfig` | |
| `refuter-limit-precedence#AC-2` | `src/gate/tests/refuter-precedence.test.ts` :: a conflicting value prints the warning once for repeated loads; equal values print none | |

## Properties

- `gate-test-run-limits#AC-1`: For any `max_parallel_runs` n and any number of concurrent gate test runs, at most n
  runs SHALL execute at the same time.
- `refuter-limit-precedence#AC-1`: For any combination of values in `execution.yaml`, `verification.yaml` and the bolt
  override, the effective value SHALL equal `execution.yaml` when it sets the key, else the bolt value, else the
  project value, else 4.

## Security Surface

- Entry points: `memory-bank/execution.yaml` and `verification.yaml` (repository files read by the gate), the `.lock`
  files under the git common directory, the profile command argv.
- Trust boundaries: lock records are written by other processes of the same user; the worker limit is spliced into an
  argv without a shell.
- Sinks: child process argv (`--maxWorkers=<integer>`), stderr log lines containing a lock path and a pid.
- Controls: values are validated integers >= 1 by the loader; the argument is built from a number, never from file text;
  no shell is used; the reclaim detection only reads the lock record and never deletes or writes a lock (the takeover
  stays in `withLock`).

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default kept)
- Justification: two stories, five criteria, changes confined to the gate test runners and the config loader; the
  default single fix pass is sufficient.

## Loop Overrides

`verification.stub_files` declares the two new modules so that the tests compile against them. No other override.

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; no decisions constrain this bolt beyond
`memory-bank/standards/coding-standards.md` (bilingual comments, gate-written files only through `aidlc-gate`).
