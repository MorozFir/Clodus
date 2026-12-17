---
stage: plan
bolt: bolt-execution-scheduler-44ef99e2
created: 2026-10-20T14:07:23Z
---

# Plan - bolt-execution (scheduler)

## Objective

Deliver the scheduling core of `aidlc-run`: bolt DAG plan and ready set (`bolt-dag-plan`), owned-paths overlap
refusal (`owned-paths-overlap`), execution limits (`execution-limits`) and the resumable loop state with cleanup
(`loop-state-resume`). The module `integrations/specsmd/src/run/scheduler/` exports the seam
`runSchedulerCommand(argv, ctx)` for the subcommands `plan`, `next`, `state`, `cleanup` and a library
(`index.ts`) that the runner calls from `start` and `finish`. `src/run/*.ts`, `cli.ts` and the runner stub are not edited.

Seam decisions (coordinator, 2026-10-20, autonomous level):

1. `start` and `finish` belong to `bolt-execution-runner-44ef99e2`. The scheduler provides the logic they need as
   library functions: `admitStart`, `recordRun`, `resumeRun`, `markFinished`, `setHandle`, `loadExecutionLimits`,
   `resolveRefuters`, `withTestRunLock`. Criteria that name `aidlc-run start|finish` are proven at the library level
   through these functions; the CLI route is the runner's.
2. `memory-bank/execution.yaml`, its JSON schema and the committed defaults comment block belong to the runner
   (`src/schema/execution.schema.json`, `src/run/execution-config.ts`, `loadExecutionConfig(root)`). The scheduler codes
   against an internal `ExecutionLimits` type with an adapter `limitsFromConfig(config)`, and ships its own
   `parseExecutionLimits(text, file)` / `loadExecutionLimits(root)` for the keys of the story, so the integration is a
   one-line switch. Fixture yaml is used in tests.
3. `.gitignore` (run-state.json) belongs to the runner (its CP-A D6); the ignore rule is verified on the integrated result.
4. Gate wiring (`src/gate/tests/config.ts`, the gate command runner) is deferred to a follow-up; proven at library level
   and listed as residual at CP-C.
5. Cross-intent bolts are not scanned; `requires_bolts` of another intent are resolved by `isIntegrated` only.

## Criteria

### bolt-dag-plan

- `bolt-dag-plan#AC-1`: **Given** an intent with bolts A and B without dependencies and bolt C with `requires_bolts: [A, B]`, **When** `aidlc-run plan --intent <intent> --json` runs, **Then** it exits 0 and `result` holds `bolts` (id, type, status, `requires`, `enables`, `integrated`), `edges`, and `waves: [["A","B"],["C"]]` (ids sorted inside a wave)
- `bolt-dag-plan#AC-2`: **Given** the same intent with nothing started, **When** `aidlc-run next --intent <intent> --json` runs, **Then** `result.ready` is `["A","B"]` and `result.blocked` holds C with reason `requires:A` and `requires:B`; **given** A and B integrated into the topic branch, **Then** `result.ready` is `["C"]`
- `bolt-dag-plan#AC-3`: **Given** `enables_bolts` of A names C but `requires_bolts` of C does not name A, **When** `plan` runs, **Then** the edge A -> C is part of the DAG and `result.notes` holds `enables-without-requires:A->C`
- `bolt-dag-plan#AC-4`: **Given** a cycle (A requires B, B requires A), **When** `plan` or `next` runs, **Then** it exits 3 with the cycle path `A -> B -> A` and prints no waves
- `bolt-dag-plan#AC-5`: **Given** a `requires_bolts` entry naming a bolt that has no `memory-bank/bolts/<id>/bolt.md`, **When** `plan` runs, **Then** it exits 3 naming the bolt and the missing id; an entry naming an existing bolt of another intent is not part of the waves and counts as satisfied only when that bolt is integrated (reason `requires:<id>` otherwise)
- `bolt-dag-plan#AC-6`: **Given** bolts with status `complete`/integrated or `in-progress` (a run without `ended` in the loop state), **When** `next` runs, **Then** integrated bolts are never in `ready`, running bolts are listed in `result.running`, and a bolt with status `blocked` is in `blocked` with reason `status:blocked`
- `bolt-dag-plan#AC-7`: **Given** the two commands, **When** their outputs are compared on the same inputs, **Then** they are deterministic (same JSON byte for byte on repeated runs) and `next` uses the same integration check as `aidlc-git bolt start`
- `bolt-dag-plan#EC-1`: Intent without bolts -> `plan` exits 0 with empty `bolts` and `waves`
- `bolt-dag-plan#EC-2`: `requires_bolts` is not a list of strings -> Exit 3, same message as `aidlc-git bolt start`
- `bolt-dag-plan#EC-3`: Self-dependency (A requires A) -> Reported as a cycle `A -> A`, exit 3
- `bolt-dag-plan#EC-4`: Duplicate entries in `requires_bolts` -> De-duplicated, note `duplicate-requires:<id>`
- `bolt-dag-plan#EC-5`: Unknown intent id -> Exit 3 "no bolts found for intent <id>" when the intent directory does not exist

### owned-paths-overlap

- `owned-paths-overlap#AC-1`: **Given** two `owned_paths` patterns, **When** the overlap function is evaluated, **Then** it returns `true` for `src/run/**` vs `src/run/plan.ts`, `docs/en/*.md` vs `docs/*/run.md`, `a/b.ts` vs `a/b.ts`, `a/**` vs `a/**/x/*.ts`, and `false` for `src/run/**` vs `src/git/**`, `src/**/*.test.ts` vs `src/run/plan.ts`, `docs/en/*.md` vs `docs/ru/*.md`
- `owned-paths-overlap#AC-2`: **Given** the overlap function, **When** a property test generates two patterns and a path, **Then** for any path that matches both patterns (`globMatch`) the function returns `true` (no false negative)
- `owned-paths-overlap#AC-3`: **Given** bolts A and B ready at the same time with overlapping `owned_paths`, **When** `aidlc-run next --intent <intent> --json` runs, **Then** A is in `ready` and B is in `blocked` with reason `overlap:A:<pattern of B>~<pattern of A>` (the first in id order is ready); `aidlc-run plan` lists the pair in `result.overlaps`
- `owned-paths-overlap#AC-4`: **Given** bolt A running (started, not integrated) and bolt B overlapping it, **When** `aidlc-run start B` runs (with or without `--backend`), **Then** it exits 3 naming A and the overlapping patterns, and creates nothing; after A is integrated into the topic branch, `next` lists B in `ready`
- `owned-paths-overlap#AC-5`: **Given** a bolt with no `owned_paths` or an empty list, **When** `next` runs while another bolt of the intent is running, **Then** the bolt is blocked with reason `owned-paths-missing` (it runs only alone), and `plan` adds note `owned-paths-missing:<id>`
- `owned-paths-overlap#AC-6`: **Given** implicit paths that every bolt touches (its own `memory-bank/bolts/<id>/`, and the unit directory `memory-bank/intents/<intent>/units/<unit>/` shared by bolts of the same unit), **When** overlap is computed, **Then** the bolt directory is never compared (unique per bolt) and the unit directory is excluded, as documented in the function docstring
- `owned-paths-overlap#EC-1`: Pattern with braces `src/{run,git}/**` vs `src/git/x.ts` -> Overlap `true` (braces expanded)
- `owned-paths-overlap#EC-2`: Trailing slash `src/run/` vs `src/run/**` -> Normalized; overlap `true`
- `owned-paths-overlap#EC-3`: Case difference `Docs/a.md` vs `docs/a.md` -> No overlap (paths are case-sensitive)
- `owned-paths-overlap#EC-4`: Three bolts pairwise overlapping -> One ready, two blocked, each reason names the first conflicting bolt
- `owned-paths-overlap#EC-5`: Overlap with a bolt of another intent running in the same repository -> Out of scope; only bolts of the same intent are compared

### execution-limits

- `execution-limits#AC-1`: **Given** `memory-bank/execution.yaml` with `schema: aidlc-execution/v1`, **When** it is loaded, **Then** it accepts `backend` (`auto|orca|subagent|session`), `max_parallel_bolts` (integer >= 1), `verifiers_per_bolt` (integer >= 1), `max_parallel_refuters` (integer >= 1), `min_free_memory_mb` (integer >= 0) and `tests` (`max_parallel_runs` integer >= 1, `max_workers` integer >= 1), and a JSON schema for it exists in `integrations/specsmd/src/schema/`
- `execution-limits#AC-2`: **Given** the file is missing or a key is absent, **When** limits are loaded, **Then** the defaults apply: `backend: auto`, `max_parallel_bolts: 5`, `verifiers_per_bolt: 2`, `max_parallel_refuters: 4`, `min_free_memory_mb: 0` (disabled), `tests.max_parallel_runs: 1`, `tests.max_workers: 2`; the defaults are written in a bilingual comment block of the committed `memory-bank/execution.yaml`
- `execution-limits#AC-3`: **Given** an invalid value (for example `max_parallel_bolts: 0` or an unknown key), **When** any `aidlc-run` command loads the file, **Then** it exits 5 naming the file, the key and the expected type
- `execution-limits#AC-4`: **Given** `max_parallel_bolts: 2`, three ready independent bolts and one running bolt, **When** `aidlc-run next --intent <intent> --json` runs, **Then** `result.ready` holds one bolt, the other two are in `blocked` with reason `limit:max_parallel_bolts=2`, and `result.limits` shows the effective values and their source (`file` or `default`)
- `execution-limits#AC-5`: **Given** `min_free_memory_mb: 4096` and an injected `MemAvailable` of 3000 MB, **When** `next` runs, **Then** `ready` is empty and every candidate is blocked with reason `memory:available=3000MB<4096MB`; `aidlc-run start` exits 3 with the same reason unless `--ignore-limits` is given, which is recorded in the run as note `limits-ignored`
- `execution-limits#AC-6`: **Given** `max_parallel_refuters` set in both `memory-bank/execution.yaml` and `memory-bank/verification.yaml` (`loop.max_parallel_refuters`), **When** the gate loads its configuration, **Then** the value of `execution.yaml` is used and a differing value in `verification.yaml` produces a warning naming both files
- `execution-limits#AC-7`: **Given** `tests.max_parallel_runs: 1` and two bolts in different worktrees that start a gate test run at the same time, **When** both run, **Then** the runs are serialized by a lock in the common git directory (`$(git rev-parse --git-common-dir)/aidlc/test-run.lock`) and vitest receives `--maxWorkers=<tests.max_workers>`; the wait is reported in the gate output
- `execution-limits#EC-1`: `max_parallel_bolts` greater than the number of ready bolts -> All ready bolts start; no limit reason
- `execution-limits#EC-2`: Lock holder process died -> Stale lock is taken over after `isProcessAlive` fails
- `execution-limits#EC-3`: `min_free_memory_mb: 0` -> Memory check disabled; no `memory` reason ever
- `execution-limits#EC-4`: YAML with a non-integer `max_parallel_bolts: "5"` -> Exit 5 (type error), no coercion
- `execution-limits#EC-5`: Bolt-level override of `max_parallel_refuters` in `bolt.md` `verification:` -> Still wins over the project value for that bolt, as today

### loop-state-resume

- `loop-state-resume#AC-1`: **Given** `aidlc-run start` and `aidlc-run finish` calls, **When** they complete, **Then** `memory-bank/intents/<intent>/run-state.json` (`schema: aidlc-run-state/v1`) holds one entry per run with `bolt`, `backend`, `rule`, `model`, `effort`, `worktree`, `branch`, `handle` (Orca dispatch id or subagent agent id, known only after the coordinator executed the launch and set by `aidlc-run state --intent <intent> --bolt <id> --set-handle <handle>`), `status` (`starting` until the handle is set, then `running|finished|failed|integrated|cleaned`), `started`, `ended`, plus the limits snapshot; every write is atomic under a lock
- `loop-state-resume#AC-2`: **Given** a state file, **When** `aidlc-run state --intent <intent> --json` runs, **Then** it prints the runs, `ready`, `blocked` (with reasons) and `running` as `next` computes them, and exits 0; with no state file it prints an empty state and exits 0
- `loop-state-resume#AC-3`: **Given** a coordinator restart while bolt A runs on `orca` and bolt B runs on `subagent`, **When** `aidlc-run state --intent <intent> --json` runs in the new session, **Then** A is reported `running` when the Orca worker of its handle is alive (else `lost`), B is reported `lost` (subagents end with the coordinator session), and each `lost` run has `resume_hint` naming the bolt's resume point (the bolt stage or `aidlc-gate status --bolt <id>` for a verified bolt) so the coordinator restarts it with `aidlc-run start <id> --resume`
- `loop-state-resume#AC-4`: **Given** a `lost` run, **When** `aidlc-run start <id> --resume` runs, **Then** it reuses the recorded worktree and branch (no new branch), writes a new run entry linked by `resumes: <previous run index>`, and exits 3 if the worktree no longer exists
- `loop-state-resume#AC-5`: **Given** an intent whose bolts are all integrated, **When** `aidlc-run cleanup --intent <intent> --json` runs, **Then** it stops the Orca workers of finished runs, removes each bolt worktree (`git worktree remove`) and deletes each bolt branch with `git branch -d`, marks the runs `cleaned`, prints every removed item, and afterwards `git worktree list`, `git branch --list 'bolt/*'` and the Orca worker list contain nothing of the intent
- `loop-state-resume#AC-6`: **Given** a bolt branch that is not merged into the topic branch, or a worktree with uncommitted changes, **When** `cleanup` runs, **Then** that item is kept and listed in `result.kept` with the reason, the other items are removed, and the command exits 3; `--bolt <id>` limits cleanup to one bolt
- `loop-state-resume#AC-7`: **Given** a fixture DAG "A, B independent, C requires A and B" with a fake backend, **When** the loop is driven by `next`, `start`, `finish`, integration and `next` again, with a simulated coordinator restart after A and B started, **Then** the recorded state shows A and B with overlapping `started`/`ended` intervals, C started after both were integrated, and `cleanup` leaves no worktree or branch
- `loop-state-resume#AC-8`: **Given** the repository `.gitignore`, **When** `git check-ignore memory-bank/intents/<intent>/run-state.json` runs, **Then** the file is ignored; the loop state is local to the machine of the coordinator (CP3 decision 6)
- `loop-state-resume#EC-1`: State file corrupted (invalid JSON) -> Exit 5 naming the file; no state is overwritten
- `loop-state-resume#EC-2`: Two coordinator sessions write the state at once -> The lock serializes them; the second waits or fails with the lock timeout
- `loop-state-resume#EC-3`: Orca unreachable during `state` after restart -> Orca runs are reported `unknown` with the probe notes, not `lost`
- `loop-state-resume#EC-4`: Worktree removed by hand before `cleanup` -> Item reported as already absent; not an error
- `loop-state-resume#EC-5`: `cleanup` on an intent with a running bolt -> Running bolt items are kept with reason `running`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); new code only under
  `integrations/specsmd/src/run/scheduler/`
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`,
  `integrations/specsmd/**/test-helpers.*`, `integrations/specsmd/test/**`); fixtures under
  `integrations/specsmd/testdata/bolt-execution-scheduler-44ef99e2/**`
- `stub_files`: `integrations/specsmd/src/run/scheduler/**`, `integrations/specsmd/src/schema/run-state.schema.json`
  (declared in `bolt.md` before `aidlc-gate init`)
- Public interfaces touched (all new):
  - Seam: `commands.ts` `runSchedulerCommand(argv: string[], ctx: { root: string; now?: () => Date; ports?: Partial<SchedulerPorts> }): Promise<{ exitCode: number; stdout: string; stderr: string }>`
    for `plan|next|state|cleanup` (`--intent`, `--json`, `--bolt`, `--set-handle`); `finish` and `start` are routed by the
    runner to the library. Unknown subcommand or missing `--intent`: exit 2. `ports` is the test seam.
  - Ports (`ports.ts`): `SchedulerPorts { isIntegrated(root, intent, bolt): Promise<boolean>; memAvailableMb(): Promise<number | undefined>; orcaWorker(handle): Promise<"alive" | "dead" | "unknown">; stopOrcaWorker(handle): Promise<void>; git: GitPort (worktreeList, worktreeRemove, branchDelete, isMerged, isClean); pathExists }` with real defaults.
  - `overlap.ts`: `patternsOverlap(a: string, b: string): boolean`, `boltsOverlap(a: OwnedPaths, b: OwnedPaths): Overlap | undefined`
    (`{ a: string; b: string }` first conflicting pair), `assertOwnedPath(entry): string` (refusal `RefusalError`).
  - `dag.ts`: `readIntentBolts(root, intent): Promise<BoltNode[]>`, `buildPlan(nodes, integrated): Plan`
    (`bolts`, `edges`, `waves`, `overlaps`, `notes`), cycle and missing-bolt refusals.
  - `next.ts`: `computeNext(input): NextResult` (`ready`, `blocked: {bolt, reasons[]}[]`, `running`, `limits`, `notes`).
  - `limits.ts`: `ExecutionLimits`, `DEFAULT_LIMITS`, `parseExecutionLimits`, `loadExecutionLimits`, `limitsFromConfig`,
    `readMemAvailableMb`, `resolveRefuters(exec, verification)`.
  - `state.ts`: `readRunState`, `recordRun`, `resumeRun`, `setHandle`, `markFinished`, `classifyRuns` (`running|lost|unknown` + `resume_hint`),
    file format `memory-bank/intents/<intent>/run-state.json`, `schema: aidlc-run-state/v1`; JSON schema
    `src/schema/run-state.schema.json`.
  - `admit.ts`: `admitStart(input): AdmitResult` (overlap with a running bolt, limits, memory, `ignoreLimits` records note `limits-ignored`).
  - `cleanup.ts`: `cleanupIntent(ctx, { intent, bolt? }): CleanupResult` (`removed`, `kept` with reasons).
  - `test-lock.ts`: `withTestRunLock(commonDir, options, fn)`, `testWorkersArg(limits)`.
  - Output contract: with `--json` stdout is `{"result": <object>}` with sorted, stable key order and no clock values except
    `state` fields recorded in the file; failures print `{"error": {"exit_code": n, "message": "..."}}`; exit codes 0 ok,
    2 usage, 3 refusal (cycle, missing bolt, kept items), 5 configuration or corrupted state.

## Planned Traceability

Test files live next to the code in `integrations/specsmd/src/run/scheduler/`; names are fixed by the test author in
`vc-02-test-plan.md`.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `bolt-dag-plan#AC-1` | dag-plan.test.ts :: plan DAG waves | handler `plan --json` |
| `bolt-dag-plan#AC-2` | next.test.ts :: next ready and blocked | handler `next`, injected `isIntegrated` |
| `bolt-dag-plan#AC-3` | dag-plan.test.ts :: enables-without-requires edge and note | |
| `bolt-dag-plan#AC-4` | dag-plan.test.ts :: cycle refusal | exit 3, path `A -> B -> A`, no waves |
| `bolt-dag-plan#AC-5` | dag-plan.test.ts :: missing and foreign requires | |
| `bolt-dag-plan#AC-6` | next.test.ts :: integrated, running, blocked status | |
| `bolt-dag-plan#AC-7` | next.test.ts :: byte-identical output; shares the integration check | determinism property; "same check as `aidlc-git bolt start`" is proven by the default port calling `IntegrationHistory` against a temporary git repository |
| `bolt-dag-plan#EC-1..5` | dag-plan.test.ts :: edge cases | empty intent, non-list requires, self cycle, duplicates, unknown intent |
| `owned-paths-overlap#AC-1` | overlap.test.ts :: pattern table | |
| `owned-paths-overlap#AC-2` | overlap.test.ts :: no false negative property | fast-check |
| `owned-paths-overlap#AC-3` | next.test.ts :: overlap blocks second bolt; dag-plan.test.ts :: overlaps listed | |
| `owned-paths-overlap#AC-4` | admit.test.ts :: start refused while overlapping bolt runs | library level (`admitStart`); CLI route is the runner's |
| `owned-paths-overlap#AC-5` | next.test.ts :: owned-paths-missing | |
| `owned-paths-overlap#AC-6` | overlap.test.ts :: implicit paths excluded | |
| `owned-paths-overlap#EC-1..5` | overlap.test.ts, next.test.ts | braces, trailing slash, case, three bolts, other intent |
| `execution-limits#AC-1` | limits.test.ts :: accepted keys | JSON schema file itself: `manual` (runner-owned, see seam 2) |
| `execution-limits#AC-2` | limits.test.ts :: defaults | committed `memory-bank/execution.yaml` comment block: `manual` (runner-owned) |
| `execution-limits#AC-3` | limits.test.ts :: invalid value exit 5 | handler returns exit 5 naming file, key and type |
| `execution-limits#AC-4` | next.test.ts :: max_parallel_bolts | `limits` with source |
| `execution-limits#AC-5` | next.test.ts :: memory threshold; admit.test.ts :: start refused unless ignoreLimits | |
| `execution-limits#AC-6` | limits.test.ts :: resolveRefuters precedence and warning | gate wiring deferred (seam 4): `manual` for the gate-side check |
| `execution-limits#AC-7` | test-lock.test.ts :: serialized runs, stale lock takeover | library level; gate output wiring deferred (seam 4) |
| `execution-limits#EC-1..5` | limits.test.ts, next.test.ts, test-lock.test.ts | the `bolt.md` override edge case is a gate behaviour, unchanged: `manual` |
| `loop-state-resume#AC-1` | state.test.ts :: run entries and atomic write | |
| `loop-state-resume#AC-2` | commands.test.ts :: state output | |
| `loop-state-resume#AC-3` | state.test.ts :: restart classification | running / lost / unknown, `resume_hint` |
| `loop-state-resume#AC-4` | state.test.ts :: resumeRun | reuses worktree and branch, `resumes` link, exit-3 refusal |
| `loop-state-resume#AC-5` | cleanup.test.ts :: removes worktrees, branches, workers | real temporary git repository with a fake Orca port |
| `loop-state-resume#AC-6` | cleanup.test.ts :: kept items and exit 3 | |
| `loop-state-resume#AC-7` | loop-fixture.test.ts :: DAG with restart | fake backend, real git repository |
| `loop-state-resume#AC-8` | manual | `.gitignore` is runner-owned; checked with `git check-ignore` on the integrated result (CP-C) |
| `loop-state-resume#EC-1..5` | state.test.ts, cleanup.test.ts | corrupted JSON, lock contention, Orca unreachable, worktree gone, running bolt |
| Evidence: stall detection | state.test.ts :: last_progress per run | `state` reports per run `last_commit`/`last_phase_change`/`last_progress` (heartbeats are not progress) |
| Evidence: cleanup order | cleanup.test.ts :: running or not-yet-done runs kept | integrate only after `worker_done`; cleanup never removes a run without `ended`; Orca worker stopped before worktree removal |
| Evidence: restart and reboot | state.test.ts, loop-fixture.test.ts | state file survives; second restart classification is idempotent |

## Properties

- `owned-paths-overlap#AC-2`: For any two glob patterns and any path, if the path matches both patterns then
  `patternsOverlap(a, b)` SHALL be true.
- `owned-paths-overlap#AC-1`: For any patterns `a` and `b`, `patternsOverlap(a, b)` SHALL equal `patternsOverlap(b, a)`.
- `bolt-dag-plan#AC-7`: For any acyclic set of bolts, two runs of `plan` and `next` SHALL produce byte-identical output.
- `bolt-dag-plan#AC-1`: For any acyclic set of bolts, every edge SHALL point from a lower wave to a higher wave and each
  bolt SHALL occur in exactly one wave.
- `execution-limits#AC-4`: For any limits and any running set, `ready` SHALL contain at most
  `max_parallel_bolts - running` bolts, and no two bolts of `ready` or of `running + ready` SHALL overlap.
- `loop-state-resume#AC-1`: For any sequence of `recordRun`, `setHandle`, `markFinished` calls, the file SHALL parse
  against the schema and keep one entry per run in call order.

## Security Surface

- Entry points: argv of `runSchedulerCommand` (`--intent`, `--bolt`, `--set-handle`); `bolt.md` frontmatter
  (`requires_bolts`, `owned_paths`, ids); `memory-bank/execution.yaml`; `run-state.json`; `/proc/meminfo`.
- Trust boundaries: files in the repository and in the state directory are data; `run-state.json` is machine-local but is
  parsed defensively (its `worktree`, `branch`, `handle` values flow into git and Orca calls).
- Sinks: `git worktree remove`, `git branch -d`, `orca` worker stop (all argument arrays, no shell); file writes of
  `run-state.json` and the test-run lock; JSON output. Ids are validated as kebab-case identifiers; `owned_paths` entries
  refuse absolute paths, `..`, leading `:` or `-`; cleanup removes only worktrees registered in `git worktree list`
  whose branch is `bolt/<id>` of a run of the intent; `branch -d` (never `-D`) keeps unmerged branches.

## Loop budget

`max_rounds: 4`, `max_extra_rounds: 1` (project defaults: 3 and 1). Justification: see the table below; written to the
`verification.loop` override in `bolt.md` before `aidlc-gate init`.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `max_rounds` | 4 | 28 acceptance criteria and 20 edge cases over four stories, a new module with git, Orca and file-system sinks (cleanup removes worktrees and branches) and a pattern-intersection algorithm that attracts boundary findings; one more round than the default. `max_extra_rounds` keeps the default 1. |

No profile or threshold overrides.

## Prior Decisions

`memory-bank/standards/decision-index.md`: not present at this base commit; CP3 decisions of the intent apply (6:
`run-state.json` is git-ignored machine-local state; 5: `events.jsonl` is committed by the coordinator, not by the
scheduler).
