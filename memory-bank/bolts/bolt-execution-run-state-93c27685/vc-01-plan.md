---
stage: plan
bolt: bolt-execution-run-state-93c27685
created: 2026-11-03T01:00:00Z
---

# Plan - bolt-execution-run-state

## Objective

`aidlc-run start` admits and records a start under one lock; `aidlc-run finish` is serialized per topic worktree,
records the integration outcome exactly (`integrated` only after a merge and the events commit; a run that was not merged
stays active with the reason); failures of `start`/`finish`/state name their class and path or command. Every finding
listed for FR-2 ends in `fixed`, `already closed` or `accepted`. Stories: run-start-admission-lock,
run-finish-integration-state, run-named-causes.

## Criteria

### run-start-admission-lock

- `run-start-admission-lock#AC-1`: **Given** the limit reached by one start, **When** two starts run concurrently at the limit, **Then** exactly one is admitted
- `run-start-admission-lock#AC-2`: **Given** a retry of a failed start, **When** it runs, **Then** one run record exists, not a repeated record
- `run-start-admission-lock#AC-3`: **Given** a subagent worker, **When** it starts, **Then** `AIDLC_BOLT` is set
- Edge cases: `none`

### run-finish-integration-state

- `run-finish-integration-state#AC-1`: **Given** `bolt_integration: pr`, **When** `finish` runs, **Then** the bolt is not taken as merged
- `run-finish-integration-state#AC-2`: **Given** a non-zero exit of `aidlc-git integrate`, **When** `finish` handles it, **Then** the run stays active with the reason
- `run-finish-integration-state#AC-3`: **Given** a successful finish, **When** it completes, **Then** run status `integrated` is written, after the events commit and with a refusal of that commit reported, not swallowed
- `run-finish-integration-state#AC-4`: **Given** two finishes in one topic worktree, **When** they run in parallel, **Then** they are serialized
- Edge cases: `none`

### run-named-causes

- `run-named-causes#AC-1`: **Given** a failing `start`/`finish`/`state` call, **When** the cause is a known class (missing worktree, bad record, lock timeout, git failure), **Then** the message names the class and the path or command
- `run-named-causes#AC-2`: **Given** the findings of this class, **When** the unit is settled, **Then** every listed finding id ends in exactly one of `fixed` (a repro test that failed before passes after), `already closed` (the closing test is named) or `accepted` (documented limit with rationale), recorded in the implementation notes of the owning bolt
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts` (owned: `run/start.ts`, `run/admission.ts`,
  `run/run-state.ts`, `run/finish.ts`, `run/integration.ts`, `run/brief.ts`, `run/subagent.ts`, `run/types.ts`,
  `run/scheduler/**`, `run/questions/commit-events.ts`, `hook/worker-profile.ts`).
- `test_globs`: profile defaults.
- `stub_files`: none.
- Public interfaces touched: `runStart`, `admitRun`, `recordRun` (admission under the run-state lock),
  `finishRun` / `integrateRun` / `IntegrationSteps.integrate` (outcome of the integration step), `finishOutcome`
  result `integration` block, `commitCoordinatorEvents` (named error), `findRunOfWorktree`, `subagentCommandPrefix`
  (`AIDLC_BOLT`), `buildSpawnSpec`.
- Design:
  - Start: admission and `recordRun` run in one critical section under the run-state lock (`runStateLockDir`):
    `recordRun` takes an admission callback that re-reads the state under the lock and refuses when `admitStart`
    refuses; two concurrent starts at the limit admit one.
  - Start errors: the original error of a failed start is thrown; a failing rollback (`removeRunFiles`,
    `removeStartingRun`) is appended to the message, never replaces it; a git-step failure names the command, the
    planned branch and worktree and does not claim a rollback it did not do.
  - Subagent worker: the command prefix exports `AIDLC_BOLT=<bolt>` next to `AIDLC_ROLE` and `AIDLC_BACKEND`; the
    hook accepts the prefix and the run brief shows it.
  - Finish: the run record is appended once per run (note `run-started:<started>` makes a retry reuse the record).
    `aidlc-git integrate` runs with `--json`; mode `pr` or a non-zero exit leaves the run active (`ended: null`) and
    reports the reason (MR/PR text for `pr`, the `--continue` procedure for a conflict). A merged run: events commit
    first, `markIntegrated` after it; a refused events commit is reported as a named error and the run stays
    `finished` (retryable). The events commit error is a distinct `AidlcError` class so callers that swallow
    `RefusalError` do not hide it.
  - Serialization: the whole integration of a finish runs under a lock in the topic worktree
    (`<git-common-dir>/aidlc/finish-<topic-hash>.lock` via `withLock`).
  - Named causes: errors of `start`/`finish`/state name the class (missing worktree, bad record, lock timeout, git
    failure) and the path or command; a lock timeout of the run-state lock names the lock directory;
    `findRunOfWorktree` reports an unreadable run state or a failing `git worktree list` instead of skipping.
- Not changed: gate code, `bolt-start` skill text (handed over, see settlement of f-9b6fc93ff9fd).

## Settlement of the listed findings (proposal)

| Finding | Disposition | Basis |
|---------|-------------|-------|
| f-73cc62097fa7 | fixed | repro: `pr` mode integrate leaves the run active, not integrated |
| f-7465aeea0ea4 | fixed | repro: non-zero exit leaves the run active with the reason |
| f-36c84f023cb4 | fixed | repro: retried finish has one run record |
| f-3221f77da662 | fixed | repro: events commit refused -> run not `integrated`, refusal reported |
| f-3525e85cfeae | fixed | repro: events commit error is not a `RefusalError`, names the cause |
| f-597880414246 | fixed | repro: two concurrent starts at the limit |
| f-7392304439b9 | fixed | repro: two parallel finishes are serialized |
| f-7f705d4025a8 | fixed | repro: missing bolt worktree names the path (already closed if red shows a passing run) |
| f-912a58adb5b4 | fixed | tests for each clause of the skip rule via a repro of the new outcome rules (else accepted: test-only) |
| f-fd0c90407ed0 | accepted | previous runner format never left the unreleased feature branch; the error names file, position and key |
| f-819d59671d8d | already closed | `finish.test.ts` "aidlc-run-wiring#AC-4 finish integrates the bolt branch ... marks the run integrated" |
| f-c7caf78bc189 | fixed | repro: failing rollback does not replace the start error |
| f-dc0c768f980c | fixed | repro: git-step timeout names branch and worktree, no false rollback claim |
| f-e0c4032fb970 | fixed | repro: `findRunOfWorktree` reports an invalid run state / git failure |
| f-17db53f730a2 | fixed | repro: subagent prefix sets `AIDLC_BOLT`; finish is refused for any worker (finish-isolation) |
| f-f2f5b5b7d843 | fixed | same as f-17db53f730a2 |
| f-45133c0a7644 | fixed (test-only, see risk) | dry-run worktree equals the worktree of a real start |
| f-3650b45734e6 | fixed (test-only, see risk) | brief rule test asserts the exact question rule |
| f-9b6fc93ff9fd | accepted | `bolt-start` skill is vendored text outside the owned paths; handed to the docs-sync bolt |
| f-e7b546d9ac1e | accepted | criterion wording of a closed intent; decision f-ff182667d8a1 stands |
| f-11faf237760d | accepted | message of the gate decision guard (`gate/loop/context.ts`), outside the owned paths; the refusal itself is unchanged |

Risk: a test-only finding cannot have a test that fails before the change; the red gate requires failing tests. These
are planned as `manual` (reason: test-only) unless the coordinator decides otherwise at CP-A.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `run-start-admission-lock#AC-1` | start.test.ts :: two concurrent starts at the limit admit exactly one | real run-state lock |
| `run-start-admission-lock#AC-2` | finish.test.ts :: a retried finish leaves one run record; start.test.ts :: a retried failed start leaves one run entry | |
| `run-start-admission-lock#AC-3` | worker-profile.test.ts :: subagent command prefix sets AIDLC_BOLT; brief.test.ts :: subagent brief shows the prefix with AIDLC_BOLT | |
| `run-finish-integration-state#AC-1` | integration.test.ts :: bolt_integration pr is not taken as merged | |
| `run-finish-integration-state#AC-2` | integration.test.ts :: non-zero exit of integrate leaves the run active with the reason | conflict keeps the --continue procedure |
| `run-finish-integration-state#AC-3` | integration.test.ts :: integrated is written after the events commit; refused events commit is reported | commit-events.test.ts :: error class |
| `run-finish-integration-state#AC-4` | integration.test.ts :: two parallel finishes in one topic worktree are serialized | |
| `run-named-causes#AC-1` | start.test.ts, finish.test.ts, run-state tests :: named class and path/command for missing worktree, bad record, lock timeout, git failure | |
| `run-named-causes#AC-2` | manual | settlement table recorded in vc-03-implementation-notes.md |

## Properties

- `run-start-admission-lock#AC-1`: For any number N of concurrent starts above the limit L, exactly L are admitted.

## Security Surface

- Entry points: `aidlc-run start|finish` arguments and environment, `bolt.md`, `run-state.json`, output of
  `aidlc-git integrate`.
- Trust boundaries: the bolt worktree is written by the worker (untrusted); the lock files are in the git common dir.
- Sinks: lock files, `run-state.json`, `model-runs.jsonl`, topic commits, process execution of `aidlc-git`.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default)
- Justification: three stories, nine criteria, concurrency-sensitive code in a public command; one fix pass is enough.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist: `none`.
