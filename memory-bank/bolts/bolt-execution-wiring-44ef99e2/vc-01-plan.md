---
stage: plan
bolt: bolt-execution-wiring-44ef99e2
created: 2026-10-28T22:30:00Z
---

# Plan - bolt-execution (wiring)

## Objective

Wire the integrated runner, scheduler and question modules into one `aidlc-run` (story `aidlc-run-wiring`): the
command modules replace both `commands.stub.ts` files, `start` asks the scheduler for admission and records the run
with the scheduler's loop state, `finish` completes the bolt record, integrates the bolt branch and commits the
coordinator events, `aidlc-git intent finish` commits uncommitted `events.jsonl` lines, and one loader reads
`memory-bank/execution.yaml`.

Design decisions (made by the bolt executor under the developer rule 2026-10-28, review after the bolt end):

1. One run-state implementation. `src/run/scheduler/state.ts` is the writer and reader of `run-state.json`; the
   runner's `src/run/run-state.ts` becomes a facade over it (`activeRun`, `findRunOfWorktree` stay, its own writer and
   validator are removed). Run entries keep the scheduler shape (`handle`, `limits`, `notes`, status
   `starting|running|finished|failed|integrated|cleaned`); the fields the runner needs on top (`client`) are kept as
   an optional field of the scheduler entry, and the outcome is the status (`finished` = completed, `failed`).
2. Admission in `start` (new `src/run/admission.ts`): `readIntentBolts` + `readRunState` + `loadExecutionConfig`
   limits through `limitsFromConfig` + `readMemAvailableMb` + integrated set -> `admitStart`. A refusal throws
   `RunRefusedError` (exit 3) carrying the scheduler message; nothing is created. The admission runs after the
   existing validation and before any file or git effect, also under `--dry-run` (read-only).
3. Recording in `start`: `recordRun` (status `starting`, planned worktree and branch, limits snapshot, notes of the
   admission and of the selection) before the git step; after the git step `setHandle` with the value of the new
   option `--handle <id>` when given (status `running`). Without `--handle` the run stays `starting` with
   `handle: null` until the coordinator runs `aidlc-run state --bolt <id> --set-handle <id>` (the scheduler probes an
   unset handle as `unknown`, never as lost). `session` backend: handle is the value given, else none. A failure
   after the record removes the run entry as today.
4. `start --resume` (flag): `resumeRun` on the latest run of the bolt; refuses (exit 3) unless the recorded worktree
   is listed by `git worktree list` (port `worktreeList` of the scheduler) - the scheduler residual. No new
   worktree, no `aidlc-git bolt start`; the brief is rewritten for the recorded worktree.
5. `finish` (new `src/run/integration.ts`): with outcome `completed`: (a) `complete`: when `bolt.md` of the bolt
   worktree is not `status: complete`, run `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt>` in the bolt worktree
   and commit the resulting changes on the bolt branch; (b) `integrate`: `aidlc-git integrate --bolt <bolt> --intent
   <intent>` with cwd = topic worktree (`topicBranchOf` / worktree of `git.topic_branch`); (c) `markFinished` and the
   status `integrated` (new `markIntegrated` in `scheduler/state.ts`, follow-up f-819d59671d8d); (d)
   `commitCoordinatorEvents(topicRoot, intent)`. Outcome `failed`: `markFinished(failed)` only. An integration
   conflict (exit of `aidlc-git integrate` that leaves the merge open) leaves the run `finished` (not `integrated`),
   commits nothing more, prints the `aidlc-git integrate --continue` procedure and exits with the integrate code; the
   run record of the model run is appended before integration, as today. Session bolts (no bolt branch) skip (b).
6. Question and scheduler commands: `cli.ts` imports `runQuestionsCommand` / `QUESTION_COMMANDS` from
   `questions/commands.ts` and `runSchedulerCommand` / `SCHEDULER_COMMANDS` from `scheduler/commands.ts`; the two
   `commands.stub.ts` files are deleted. The scheduler context receives the injectable `ports`.
7. One loader: `scheduler/limits.ts` `loadExecutionLimits` delegates to the runner's `loadExecutionConfig` through
   `limitsFromConfig`; `parseExecutionLimits` is removed from the production path (kept exported only if a test
   imports it - the tests are rewritten against the single loader).
8. `aidlc-git intent finish`: `src/git/commands/finish.ts` commits the uncommitted `events.jsonl` lines on the topic
   branch (`commitCoordinatorEvents`) before the finish checks, only when the current branch is the topic branch of
   the intent (otherwise the command refuses as before and nothing is committed).

## Criteria

### aidlc-run-wiring

- `aidlc-run-wiring#AC-1`: **Given** `aidlc-run plan|next|state|cleanup`, **When** they run, **Then** they call `runSchedulerCommand` of `src/run/scheduler/commands.ts`; `aidlc-run ask|inbox|answer` call `runQuestionsCommand` of `src/run/questions/commands.ts`; both `commands.stub.ts` files are deleted and no source imports them
- `aidlc-run-wiring#AC-2`: **Given** `aidlc-run start <bolt>`, **When** the scheduler refuses the bolt (limit, memory, overlapping `owned_paths`, unmet dependency), **Then** start exits with the scheduler's refusal code and message and launches nothing; when admitted, the run is recorded with `recordRun` and the worker handle with `setHandle`
- `aidlc-run-wiring#AC-3`: **Given** `aidlc-run start <bolt> --resume`, **When** it runs, **Then** it uses `resumeRun` and refuses unless the bolt worktree is registered in `git worktree list` (scheduler residual)
- `aidlc-run-wiring#AC-4`: **Given** `aidlc-run finish <bolt>` after the worker reported done, **When** it runs, **Then** it completes the bolt record, integrates the bolt branch with `aidlc-git integrate` from the topic worktree (CP3 #11), marks the run integrated (`markFinished` and the integrated status, follow-up f-819d59671d8d), and commits `events.jsonl` with `commitCoordinatorEvents` (CP3 #5); an integration conflict leaves the run finished-not-integrated and prints the `integrate --continue` procedure
- `aidlc-run-wiring#AC-5`: **Given** `aidlc-git intent finish`, **When** `events.jsonl` has uncommitted lines, **Then** they are committed on the topic branch before the finish checks (CP3 #5)
- `aidlc-run-wiring#AC-6`: **Given** `memory-bank/execution.yaml`, **When** the scheduler reads limits, **Then** it uses the runner's `loadExecutionConfig` through `limitsFromConfig` (one schema, one loader)

Story edge cases: none. Planned edge cases added by the plan (each is a test, none changes the story):

- `aidlc-run-wiring#EC-1`: `start --dry-run` for a refused bolt -> exit 3 with the scheduler message, nothing written
- `aidlc-run-wiring#EC-2`: `start` fails after the git step -> the `recordRun` entry is removed (no stale `starting` run)
- `aidlc-run-wiring#EC-3`: `finish --outcome failed` -> `markFinished(failed)`, no integration, no events commit
- `aidlc-run-wiring#EC-4`: `finish` of a session bolt (no bolt branch) -> run marked integrated, `aidlc-git integrate` not called
- `aidlc-run-wiring#EC-5`: `finish` when no event lines are uncommitted -> run integrated, no events commit
- `aidlc-run-wiring#EC-6`: `intent finish` on a branch other than the topic branch -> refused as before, no events commit

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); the bolt edits only its `owned_paths`
  (`src/run/**`, `src/git/commands/finish*.ts`, `src/git/finish/**`)
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `**/test-helpers.*`, `test/**`,
  `vitest.config.*`); fixtures in `integrations/specsmd/testdata/bolt-execution-wiring-44ef99e2/**`
- `stub_files`: `integrations/specsmd/src/run/admission.ts`, `integrations/specsmd/src/run/integration.ts` (new
  modules; stubs throw `NotImplementedError`)
- Public interfaces touched: `aidlc-run start [--resume] [--handle <id>]`, `aidlc-run finish`, `aidlc-run
  plan|next|state|cleanup|ask|inbox|answer` routing, `aidlc-git intent finish`, `RunDeps` (new optional ports),
  `scheduler/state.ts` (`markIntegrated`, optional `client`), `scheduler/limits.ts` (`loadExecutionLimits`),
  `run-state.ts` facade (`activeRun`, `findRunOfWorktree`, `readRunState`), `run-state.json` format (scheduler shape)

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `aidlc-run-wiring#AC-1` | `src/run/wiring-routing.test.ts` :: routes scheduler and question commands; stub files absent; no stub import (source scan) | |
| `aidlc-run-wiring#AC-2` | `src/run/admission.test.ts`, `src/run/start.test.ts` :: refusal per reason (limit, memory, overlap, dependency) exits 3 and creates nothing; admitted run recorded and handle set | |
| `aidlc-run-wiring#AC-3` | `src/run/start.test.ts` :: resume uses `resumeRun`, refuses an unregistered worktree | |
| `aidlc-run-wiring#AC-4` | `src/run/integration.test.ts`, `src/run/finish.test.ts` :: complete, integrate from topic worktree, integrated status, events commit; conflict leaves finished and prints the procedure | git ports injected; one test with real git repositories |
| `aidlc-run-wiring#AC-5` | `src/git/commands/finish-events.test.ts` :: uncommitted lines committed before the checks | real git repository |
| `aidlc-run-wiring#AC-6` | `src/run/scheduler/limits.test.ts` :: scheduler limits equal `limitsFromConfig(loadExecutionConfig)`; invalid file reported once by the runner loader | |
| `aidlc-run-wiring#EC-1..EC-6` | tests named after the edge case in the files above | |

## Properties

- `aidlc-run-wiring#AC-2`: For any combination of running bolts, limits and free memory, `start` creates a run entry iff `admitStart` admits the bolt, and a refused start leaves `run-state.json`, the work trees and the branches unchanged.

## Security Surface

- Entry points: `aidlc-run start|finish` arguments (`--handle`, bolt id), `bolt.md` frontmatter (`owned_paths`,
  `requires_bolts`), `memory-bank/execution.yaml`, `run-state.json`
- Trust boundaries: bolt id and handle values reach `git`, `node bolt-complete.cjs`, `aidlc-git` and Orca as
  argument arrays; run-state content read back from the work tree
- Sinks: child processes (argument arrays, no shell; values starting with `-` rejected), commits on the bolt and topic
  branches, `run-state.json`, `events.jsonl`

## Loop Overrides

none

## Loop budget

`max_rounds: 3`, `max_extra_rounds: 1` (project defaults kept). Medium bolt: six criteria, wiring of existing
modules, one new state transition. Under the developer rule 2026-10-28 the first verify round is the final review:
the remaining findings are settled at CP-C, no fix rounds.

## Prior Decisions

`memory-bank/standards/decision-index.md`: not present. Binding: inception CP3 decisions #5 (events commit), #11
(integrate from the topic worktree) of `parallelisation-44ef99e2`; follow-up f-819d59671d8d (integrated status).
