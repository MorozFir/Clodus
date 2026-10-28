---
stage: test
bolt: bolt-execution-wiring-44ef99e2
created: 2026-10-28T23:30:00Z
---

# Test Plan - bolt-execution (wiring)

## Summary

Five new test files (`admission.test.ts`, `integration.test.ts`, `wiring-routing.test.ts`,
`git/commands/finish-events.test.ts`, plus the new blocks in `start.test.ts`/`finish.test.ts`) and adapted existing
tests. New tests: 35, one of them a property test (fast-check, 15 runs, seed 20261028). Two stubs (`admission.ts`, `integration.ts`).
Fixture `testdata/bolt-execution-wiring-44ef99e2/events.jsonl`.

Adapted tests (old runner run-state shape and the removed `parseExecutionLimits`):

- `src/run/test-helpers.ts`: per-bolt owned paths `src/<slug>/**` (two fixture bolts no longer overlap), new bolt
  `core-overlap-1a2b3c4d` owning `src/short/**`, a `bolt.md` for `core-missing-1a2b3c4d` (the scheduler refuses an
  intent whose `requires_bolts` names a missing bolt), unsafe-path bolts only with `unsafeOwnedPaths`, a `.gitignore`
  copied from the repository `memory-bank/` lines, `FixtureLimits`, fake exec modes `gitStart: simulated|no-json`,
  simulated `bolt-complete.cjs` (sets `status: complete`, the real script needs `node_modules`), `gitCallsIn`,
  `completeCalls`, `runDeps` (default free memory 65 536 MB), scheduler-shape helpers and `recordedSteps`.
- `cli.test.ts`: the stub tests are removed (replaced by `wiring-routing.test.ts`); start help lists `--resume`,
  `--handle`.
- `finish.test.ts`, `findings-r2.test.ts`: `finish` runs with recorded integration steps.
- `profile.test.ts`: owned path assertion `src/long/**`; `start.test.ts` EC-2 profile test uses `unsafeOwnedPaths`.
- `scheduler/limits.test.ts`: rewritten against `loadExecutionLimits` (single loader, runner defaults
  `verifiers_per_bolt: 3`, `min_free_memory_mb: 1024`); `scheduler/next.test.ts` default report updated accordingly.
- `hook/test-helpers.ts`, `autonomy/decide-allowed-runner.test.ts`: run-state fixtures in the scheduler shape
  (`handle`, `limits`, `notes`, no `client`/`outcome`); they fail now (current runner reader requires `client`) and
  pass once `run-state.ts` is the facade over `scheduler/state.ts`.

Interfaces the tests rely on (to be added by the implementation):

- `RunDeps.scheduler?: Partial<SchedulerPorts>` (admission, resume, scheduler commands) and
  `RunDeps.integration?: Partial<IntegrationSteps>` (finish); `RunDeps.exec` is used by the default steps.
- `aidlc-run start --handle <id>` and `--resume`; `SchedulerContext.ports` from `RunDeps.scheduler`.
- `loadExecutionLimits` rejects with the `RunConfigError` of `loadExecutionConfig` and keeps `sources`.

## Tests

- `integrations/specsmd/src/run/wiring-routing.test.ts` - routing through `runRunCli`, stub files absent, no stub
  import (AC-1)
- `integrations/specsmd/src/run/admission.test.ts` - `admitRun` refusals per reason and admitted limits (AC-2)
- `integrations/specsmd/src/run/start.test.ts` - refusals through `start`, recording and handle, dry run, rollback,
  resume, property (AC-2, AC-3, EC-1, EC-2)
- `integrations/specsmd/src/run/integration.test.ts` - `integrateRun` with injected steps (AC-4, EC-3, EC-4, EC-5)
- `integrations/specsmd/src/run/finish.test.ts` - finish on real git (AC-4, EC-5) and with injected steps (AC-4
  conflict, EC-3, EC-4)
- `integrations/specsmd/src/git/commands/finish-events.test.ts` - `intent finish` events commit on real git (AC-5,
  EC-6)
- `integrations/specsmd/src/run/scheduler/limits.test.ts` - single loader (AC-6)
- `integrations/specsmd/src/run/cli.test.ts` - start help lists `--resume` and `--handle` (AC-3)

## Stubs

- `integrations/specsmd/src/run/admission.ts` - `admitRun(request, ports)`, `AdmissionPorts`, `AdmissionRequest`,
  `Admission`; rejects with `NotImplementedError`
- `integrations/specsmd/src/run/integration.ts` - `integrateRun(input, options)`, `defaultIntegrationSteps(exec)`,
  `IntegrationSteps` (`topicRoot`, `complete`, `integrate`, `commitEvents`), `StepOutput`, `CompleteInput`,
  `IntegrateInput`, `IntegrateRunInput`, `IntegrateRunResult`; throw or reject with `NotImplementedError`

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "aidlc-run-wiring#AC-1":
    tests:
      - "integrations/specsmd/src/run/wiring-routing.test.ts::aidlc-run routing of the scheduler and question commands > aidlc-run-wiring#AC-1 plan, next, state and cleanup run the scheduler commands"
      - "integrations/specsmd/src/run/wiring-routing.test.ts::aidlc-run routing of the scheduler and question commands > aidlc-run-wiring#AC-1 ask, inbox and answer run the question commands"
      - "integrations/specsmd/src/run/wiring-routing.test.ts::aidlc-run routing of the scheduler and question commands > aidlc-run-wiring#AC-1 both commands.stub.ts files are deleted and no source imports them"
  "aidlc-run-wiring#AC-2":
    tests:
      - "integrations/specsmd/src/run/admission.test.ts::admission of aidlc-run start > aidlc-run-wiring#AC-2 a refusal for 'limit' is a RunRefusedError with exit 3 and the scheduler message, and writes nothing"
      - "integrations/specsmd/src/run/admission.test.ts::admission of aidlc-run start > aidlc-run-wiring#AC-2 a refusal for 'memory' is a RunRefusedError with exit 3 and the scheduler message, and writes nothing"
      - "integrations/specsmd/src/run/admission.test.ts::admission of aidlc-run start > aidlc-run-wiring#AC-2 a refusal for 'overlapping owned_paths' is a RunRefusedError with exit 3 and the scheduler message, and writes nothing"
      - "integrations/specsmd/src/run/admission.test.ts::admission of aidlc-run start > aidlc-run-wiring#AC-2 a refusal for 'unmet dependency' is a RunRefusedError with exit 3 and the scheduler message, and writes nothing"
      - "integrations/specsmd/src/run/admission.test.ts::admission of aidlc-run start > aidlc-run-wiring#AC-2 an admitted bolt gets the limits of the runner loader and no run is written"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission by the scheduler > aidlc-run-wiring#AC-2 a scheduler refusal for 'limit' exits 3 with the scheduler message and launches nothing"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission by the scheduler > aidlc-run-wiring#AC-2 a scheduler refusal for 'memory' exits 3 with the scheduler message and launches nothing"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission by the scheduler > aidlc-run-wiring#AC-2 a scheduler refusal for 'overlapping owned_paths' exits 3 with the scheduler message and launches nothing"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission by the scheduler > aidlc-run-wiring#AC-2 a scheduler refusal for 'unmet dependency' exits 3 with the scheduler message and launches nothing"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission by the scheduler > aidlc-run-wiring#AC-2 an admitted start records the run in the scheduler shape with the limits snapshot and sets the given handle"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission by the scheduler > aidlc-run-wiring#AC-2 without --handle the admitted run stays starting with no handle until the handle is set"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission property > aidlc-run-wiring#AC-2 property: start records a run iff admitStart admits the bolt, and a refused start changes no run state, work tree or branch"
  "aidlc-run-wiring#AC-3":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start --resume > aidlc-run-wiring#AC-3 resume appends a run with resumeRun on the recorded worktree and branch without a new git step"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start --resume > aidlc-run-wiring#AC-3 resume refuses a recorded worktree that is not registered in git worktree list"
      - "integrations/specsmd/src/run/cli.test.ts::aidlc-run command tree > aidlc-run-wiring#AC-3 start documents --resume and --handle in its help"
  "aidlc-run-wiring#AC-4":
    tests:
      - "integrations/specsmd/src/run/integration.test.ts::integration of a finished run > aidlc-run-wiring#AC-4 a completed run is completed in its worktree, integrated from the topic worktree, marked integrated and its events are committed"
      - "integrations/specsmd/src/run/integration.test.ts::integration of a finished run > aidlc-run-wiring#AC-4 an integration conflict leaves the run finished and not integrated, commits no events and returns the integrate code with the --continue procedure"
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish integration on real git repositories > aidlc-run-wiring#AC-4 finish completes the bolt record, integrates the bolt branch from the topic worktree, marks the run integrated and commits the events"
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish integration with injected steps > aidlc-run-wiring#AC-4 an integration conflict leaves the run finished and not integrated, commits no events, prints the --continue procedure and exits with the integrate code"
  "aidlc-run-wiring#AC-5":
    tests:
      - "integrations/specsmd/src/git/commands/finish-events.test.ts::intent finish commits the coordinator events > aidlc-run-wiring#AC-5 uncommitted events.jsonl lines are committed on the topic branch before the finish checks"
      - "integrations/specsmd/src/git/commands/finish-events.test.ts::intent finish commits the coordinator events > aidlc-run-wiring#AC-5 the events are committed even when the finish checks then refuse the intent"
  "aidlc-run-wiring#AC-6":
    tests:
      - "integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits single loader > aidlc-run-wiring#AC-6 the scheduler limits equal limitsFromConfig of the runner loadExecutionConfig"
      - "integrations/specsmd/src/run/scheduler/limits.test.ts::execution-limits single loader > aidlc-run-wiring#AC-6 an invalid file is reported once with the error of the runner loader"
  "aidlc-run-wiring#EC-1":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission by the scheduler > aidlc-run-wiring#EC-1 a dry run of a refused bolt exits 3 with the scheduler message and writes nothing"
  "aidlc-run-wiring#EC-2":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission by the scheduler > aidlc-run-wiring#EC-2 a start that fails after the git step removes its recorded run and leaves no starting run"
  "aidlc-run-wiring#EC-3":
    tests:
      - "integrations/specsmd/src/run/integration.test.ts::integration of a finished run > aidlc-run-wiring#EC-3 a failed run is marked failed without completion, integration or events commit"
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish integration with injected steps > aidlc-run-wiring#EC-3 finish --outcome failed marks the run failed without completion, integration or events commit"
  "aidlc-run-wiring#EC-4":
    tests:
      - "integrations/specsmd/src/run/integration.test.ts::integration of a finished run > aidlc-run-wiring#EC-4 a session bolt without a bolt branch is marked integrated without aidlc-git integrate"
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish integration with injected steps > aidlc-run-wiring#EC-4 finish of a session bolt marks the run integrated without calling aidlc-git integrate"
  "aidlc-run-wiring#EC-5":
    tests:
      - "integrations/specsmd/src/run/integration.test.ts::integration of a finished run > aidlc-run-wiring#EC-5 without uncommitted event lines the run is integrated and no events commit is reported"
      - "integrations/specsmd/src/run/finish.test.ts::aidlc-run finish integration on real git repositories > aidlc-run-wiring#EC-5 finish without uncommitted event lines integrates the run and creates no events commit"
  "aidlc-run-wiring#EC-6":
    tests:
      - "integrations/specsmd/src/git/commands/finish-events.test.ts::intent finish commits the coordinator events > aidlc-run-wiring#EC-6 intent finish commits the events on the topic branch and on another branch refuses as before and commits no events"
properties:
  - { ref: "aidlc-run-wiring#AC-2", test: "integrations/specsmd/src/run/start.test.ts::aidlc-run start admission property > aidlc-run-wiring#AC-2 property: start records a run iff admitStart admits the bolt, and a refused start changes no run state, work tree or branch" }
extensions:
  "f-ac284ea98ddf": { tests: ["integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-ac284ea98ddf aidlc-run-wiring#AC-4 finish runs bolt-complete.cjs from the coordinator root, never the copy in the bolt worktree", "integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-ac284ea98ddf f-e76a97accaee aidlc-run-wiring#AC-4 finish runs bolt-complete.cjs with AIDLC_GIT_BIN pinned to the topic root launcher, overriding an inherited value, so no aidlc-git launcher of the bolt worktree runs"], epoch: 5 }
  "f-17a739ca29b0": { tests: ["integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-17a739ca29b0 aidlc-run-wiring#AC-4 a session run on its own bolt branch is integrated with aidlc-git integrate"], epoch: 4 }
  "f-4b910524a93b": { tests: ["integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-17a739ca29b0 aidlc-run-wiring#AC-4 a session run on its own bolt branch is integrated with aidlc-git integrate"], epoch: 4 }
  "f-f67ef9843bd2": { tests: ["integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-f67ef9843bd2 aidlc-run-wiring#AC-4 finish of a bolt already integrated by hand, with its worktree removed, marks the run integrated without running completion"], epoch: 4 }
  "f-e76a97accaee": { tests: ["integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-ac284ea98ddf f-e76a97accaee aidlc-run-wiring#AC-4 finish runs bolt-complete.cjs with AIDLC_GIT_BIN pinned to the topic root launcher, overriding an inherited value, so no aidlc-git launcher of the bolt worktree runs"], epoch: 5 }
  "f-37ab4b13a86e": { tests: ["integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-ac284ea98ddf f-e76a97accaee aidlc-run-wiring#AC-4 finish runs bolt-complete.cjs with AIDLC_GIT_BIN pinned to the topic root launcher, overriding an inherited value, so no aidlc-git launcher of the bolt worktree runs"], epoch: 7 }
```

## Properties

- `aidlc-run-wiring#AC-2`: for any combination of running bolts, limits and free memory, `start` creates a run entry
  iff `admitStart` admits the bolt, and a refused start leaves `run-state.json`, the work trees and the branches
  unchanged - `integrations/specsmd/src/run/start.test.ts::aidlc-run start admission property > aidlc-run-wiring#AC-2 property: start records a run iff admitStart admits the bolt, and a refused start changes no run state, work tree or branch`;
  generator: up to five other bolts (one overlapping the started bolt) with status starting|running|finished|failed,
  `max_parallel_bolts` 1..4, `min_free_memory_mb` in {0, 512, 1024, 2048}, free memory 0..4096 MB or unknown; the git
  step is simulated; oracle `admitStart` over `readIntentBolts`, the run state and `limitsFromConfig`.

## Manual Criteria

None.

## Extensions

Round 1, file `integrations/specsmd/src/run/integration-fixes.test.ts`; each test fails by assertion against the
current code.

- `f-ac284ea98ddf` (epoch 4): Coordinator runs bolt-complete.cjs taken from the worker-controlled bolt worktree - `integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-ac284ea98ddf aidlc-run-wiring#AC-4 finish runs bolt-complete.cjs from the coordinator root, never the copy in the bolt worktree`
- `f-17a739ca29b0` (epoch 4): finish skips aidlc-git integrate for every session run, also one with a bolt branch - `integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-17a739ca29b0 aidlc-run-wiring#AC-4 a session run on its own bolt branch is integrated with aidlc-git integrate`
- `f-4b910524a93b` (epoch 4): duplicate of `f-17a739ca29b0` (session run on its own bolt branch not integrated) - `integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-17a739ca29b0 aidlc-run-wiring#AC-4 a session run on its own bolt branch is integrated with aidlc-git integrate`
- `f-f67ef9843bd2` (epoch 4): finish crashes when the bolt worktree was already removed by integration - `integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-f67ef9843bd2 aidlc-run-wiring#AC-4 finish of a bolt already integrated by hand, with its worktree removed, marks the run integrated without running completion`

Round 2, same file; the test fails by assertion against the current code (the child environment of bolt-complete.cjs
carries the inherited AIDLC_GIT_BIN of the bolt worktree instead of the topic root launcher).

- `f-ac284ea98ddf` (epoch 5): Coordinator runs bolt-complete.cjs taken from the worker-controlled bolt worktree (still present in round 2) - `integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-ac284ea98ddf f-e76a97accaee aidlc-run-wiring#AC-4 finish runs bolt-complete.cjs with AIDLC_GIT_BIN pinned to the topic root launcher, overriding an inherited value, so no aidlc-git launcher of the bolt worktree runs`
- `f-e76a97accaee` (epoch 5): Completion still executes worker-built aidlc-git from the bolt worktree - `integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-ac284ea98ddf f-e76a97accaee aidlc-run-wiring#AC-4 finish runs bolt-complete.cjs with AIDLC_GIT_BIN pinned to the topic root launcher, overriding an inherited value, so no aidlc-git launcher of the bolt worktree runs`

Round 3 (settled at CP-C by the coordinator, no new test): `f-37ab4b13a86e` (epoch 7): the repro test of the pinned launcher checks the variable only; the same test is linked, it passes today and the finding is expected as `not-reproduced` - `integrations/specsmd/src/run/integration-fixes.test.ts::integration fixes of review round 1 > f-ac284ea98ddf f-e76a97accaee aidlc-run-wiring#AC-4 finish runs bolt-complete.cjs with AIDLC_GIT_BIN pinned to the topic root launcher, overriding an inherited value, so no aidlc-git launcher of the bolt worktree runs`
