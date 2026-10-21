---
stage: implement
bolt: bolt-execution-scheduler-44ef99e2
created: 2026-10-20T18:30:00Z
---

# Implementation Notes - bolt-execution (scheduler)

## Summary

The stub bodies of `integrations/specsmd/src/run/scheduler/` are replaced with the scheduling core of `aidlc-run`: bolt
DAG and plan, owned-paths overlap, execution limits, the ready set, admission of a start, the resumable loop state with
restart classification, the cleanup and the test-run lock. The seam `runSchedulerCommand` serves `plan`, `next`,
`state` (with `--set-handle`) and `cleanup`. The 92 locked tests of the ten scheduler test files pass; typecheck and
lint of the package report nothing.

## Files Changed

- [x] `integrations/specsmd/src/run/scheduler/overlap.ts` - pattern intersection by a product search over character automata built from the glob dialect of `src/shared/glob.ts` (braces expanded, trailing slash normalized, case-sensitive; a syntax error counts as overlap); `boltsOverlap` skips the bolt directory and the unit directory of the owning bolt; `assertOwnedPath` refuses empty, absolute, `..`, leading `:` or `-` entries.
- [x] `integrations/specsmd/src/run/scheduler/dag.ts` - reads the bolts of an intent from `memory-bank/bolts/*/bolt.md` (reusing `readBoltRecord` and `readFrontmatter`), de-duplicates `requires_bolts`, refuses unknown intent, malformed lists, missing required bolts and invalid paths; builds edges from `requires_bolts` and `enables_bolts`, detects cycles (`A -> B -> A`), computes waves by longest path, overlaps and notes.
- [x] `integrations/specsmd/src/run/scheduler/next.ts` - ready set in id order with reasons for requires, status, overlap, missing paths, memory and `max_parallel_bolts`; running bolts are those whose latest run has no `ended`; the limits report with sources.
- [x] `integrations/specsmd/src/run/scheduler/limits.ts` - YAML parsing of `aidlc-execution/v1` with strict types and unknown-key refusal (exit 5), defaults and sources, `loadExecutionLimits`, `limitsFromConfig`, `readMemAvailableMb`, `resolveRefuters`.
- [x] `integrations/specsmd/src/run/scheduler/state.ts` - `run-state.json` reader with shape validation (exit 5 naming the file), writers under `withLock` and `writeAtomic` (`recordRun`, `setHandle`, `markFinished`, `resumeRun`, `markCleaned`), and `classifyRuns` with Orca probe, resume hints and progress times.
- [x] `integrations/specsmd/src/run/scheduler/admit.ts` - `admitStart`: refusal of unknown, integrated, running or awaiting bolts, overlap and dependency refusals always, limit and memory refusals lifted by `ignoreLimits` which adds the note `limits-ignored`.
- [x] `integrations/specsmd/src/run/scheduler/cleanup.ts` - per bolt: keeps everything of a bolt with an open latest run, stops Orca workers, removes registered clean merged worktrees, prunes records of worktrees removed by hand, deletes merged branches with `git branch -d`, lists kept items with reasons, marks runs `cleaned`.
- [x] `integrations/specsmd/src/run/scheduler/ports.ts` - real ports: integration check through `IntegrationHistory` (cached per tip commit), `/proc/meminfo`, `orca orchestration worker-show` and `worker-stop` with argument arrays, git operations, `pathExists`; `resolvePorts`. `GitPort` gains `branchExists`, `worktreePrune` and `lastCommitTime`.
- [x] `integrations/specsmd/src/run/scheduler/test-lock.ts` - lock slots under `<common git dir>/aidlc/test-run.lock` through `withLock`, polling until a slot frees or the timeout passes, wait reporting, `--maxWorkers=<n>` argument.
- [x] `integrations/specsmd/src/run/scheduler/commands.ts` - argument parsing (exit 2), dispatch to the modules, output as `{"result": ...}` or `{"error": {...}}` with sorted keys; without `--json` the result is printed as indented JSON.
- [x] `integrations/specsmd/src/schema/run-state.schema.json` - JSON Schema of `aidlc-run-state/v1` (run entries, limits snapshot, status enum, optional `resumes`).

## Decisions

- **Exact pattern intersection instead of a heuristic**: an automaton product over the characters of both patterns plus one foreign character decides overlap exactly for the dialect of `globMatch`, so the no-false-negative property holds by construction.
- **Started bolts hold their paths until integrated**: a bolt whose latest run did not fail and that is not integrated blocks overlapping candidates and is neither ready nor blocked itself; a failed run frees the bolt for a new start.
- **A bolt without `owned_paths` runs alone**: it is blocked while any bolt holds paths (reason `owned-paths-missing`), and it blocks later candidates with `owned-paths-missing:<holder>`.
- **Memory reason on every candidate**: when the threshold is not met every candidate carries the memory reason; the `limit:` reason is added only to a candidate with no other reason.
- **`lost` versus `unknown`**: an orca run without a handle is reported `unknown` (the launch may be in progress), a dead worker or a subagent or session run is `lost`.
- **Cleanup holds a bolt together**: an unmerged branch keeps the worktree too (resume needs it); a dirty worktree keeps the branch without listing it; a worktree not registered on `bolt/<id>`, the main work tree, or an outside path is never removed and is reported as absent.
- **Non-JSON output** is the indented result; no separate text format is defined by the stories.
- **Orca probe** maps the `status` or `state` field of `worker-show` to alive or dead and anything else, including a failed call, to unknown.

## Deviations

- `GitPort` of `ports.ts` has three methods more than the plan lists (`branchExists`, `worktreePrune`, `lastCommitTime`); they are needed for the absent-branch report, the worktree removed by hand and the per-run progress times.
- `markCleaned` is exported from `state.ts` for the cleanup; it is not re-exported from `index.ts`.
- `limits.ts` accepts only the keys of the story; the runner keys `orca_required` and `accept_coordinator_prompts` are refused as unknown until the one-line switch to `loadExecutionConfig` of the runner (plan seam decision 2).

## Conflicts Raised

None

## Green Gate

- Last green report: none yet; the local run of `npx vitest run src/run/scheduler --maxWorkers=2` passes 92 of 92 tests.
- Attempts in this round: 1

## Dependencies Added

None. The `yaml` package already present in `package.json` parses the execution settings.

## Developer Notes

- Residuals of the plan stay open: committed `memory-bank/execution.yaml` and its schema, the `.gitignore` rule for `run-state.json`, the gate wiring of `withTestRunLock` and `resolveRefuters`, and the `start`/`finish` routes belong to the runner and to a follow-up.
- The default Orca probe depends on the field names of `orca orchestration worker-show --json`; unrecognized output is reported `unknown`, never `lost`.

## Fix round 2

Files changed (all under `integrations/specsmd/src/run/scheduler/`): `state.ts`, `admit.ts`, `cleanup.ts`, `ports.ts`, `dag.ts`. No test file, schema or dependency changed.

- **f-7958eb2fbac3**: `classifyRuns` reads `git worktree list` of the root once and queries the last commit time and the verification state only in a recorded worktree that is registered there; other recorded paths report null times. A failing list is treated as no registered worktrees.
- **f-6e776c0e3d47, f-9c93b479b927**: `resumeRun` closes the resumed run when it has no `ended`: status `failed`, `ended` now, and a note naming the index of the new run. The new run stays the only open run of the bolt, so it is no longer reported `lost` with a resume hint, also after `cleaned`.
- **f-364e909fd077**: `admitStart` passes to `computeNext` the requested bolt and only bolts whose latest run is neither `failed` nor `cleaned`, so a failed bolt neither takes a slot nor claims paths.
- **f-11032a68b8d1**: in `cleanupIntent` a failing worker stop is caught per handle and the worker is listed in `kept` with the reason `running`; the worktrees, branches and other bolts continue as before and the run of that bolt is not marked `cleaned`.
- **f-9757cbdc44e8**: `GitPort.branchDelete` takes the merged-check target `into` (the topic branch ref used by the cleanup). It verifies the ancestor relation against `into`, then deletes the ref with `git update-ref -d` bound to the verified tip and removes the `branch.<name>` config section. `git branch -d` and `-D` are not used, so the HEAD of the main work tree no longer decides.
- **f-c8bb75cdbbe3**: `readIntentBolts` skips a bolt directory only when `bolt.md` does not exist; an existing `bolt.md` that cannot be parsed is refused with exit 3 naming the bolt.
- **f-16ce92ee9bae**: when a worktree is kept (`dirty` or `unmerged`), a merged branch of that bolt is listed in `kept` with the same reason instead of being skipped silently.

Deviation: the port method `branchDelete` gained a third parameter (`into`) and no longer wraps `git branch -d` as the plan describes; the reason is the finding above.

Local results: `npx vitest run src/run/scheduler --maxWorkers=2` passes 108 of 108 tests; `npm run typecheck` and `npm run lint` report nothing.

## Fix round 3

Files changed (all under `integrations/specsmd/src/run/scheduler/`): `ports.ts`, `cleanup.ts`, `admit.ts`, `types.ts`. No test file, schema or dependency changed.

- **f-bf199204b733, f-c7cf79d54458**: `GitPort.branchDelete` reads the branch tip once, checks it is an ancestor of `into`, then refuses when `git worktree list` shows the branch checked out in any work tree (the main one included), and only then runs `git update-ref -d` with the checked tip as the old value. `-D` is not used. The cleanup catches the refusal, lists the branch in `kept` with the new reason `checked-out` (exit 3, the runs stay `finished`) and rethrows any other failure; a branch that no longer exists is reported absent. The docstrings that described `git branch -d` and the header of `cleanup.ts` were updated, and the notes of fix round 2 stay as history: the guard of `git branch -d` is now kept by the port itself.
- **f-466b481e618d**: `admitStart` refuses a bolt with a latest run only when that run is neither `failed` nor `cleaned`, so a not-integrated bolt whose latest run is cleaned is admitted, as `next` lists it ready.
- **f-4bd07b90e4fb**: a failed worker stop is followed by an `orcaWorker` probe; a worker reported `dead` is listed in `absent`, any other answer (or a failing probe) lists it in `kept` with the new reason `worker-alive` instead of `running`. The run is not marked `cleaned`, and the next cleanup stops the worker again. The worktree and branch of that bolt are still processed.
- `KeepReason` gained `checked-out` and `worker-alive`.

## Fix round 4

Findings f-07ec77d0bd32 and f-dc4b67087288. File changed: `integrations/specsmd/src/run/scheduler/cleanup.ts` (doc comment and one block in `cleanupIntent`).

- After the worker-stop step of an ended bolt, if any item of that bolt was kept as `worker-alive`, the worktrees and the branches of the bolt are also added to `kept` with reason `worker-alive` and the bolt is skipped: nothing of it is removed, its runs stay `finished`, and the command exits 3 because `kept` is not empty.
- A worker that Orca reports dead after a failed stop is still counted absent, so it does not hold the bolt; a later cleanup that stops the worker or finds it dead removes the worktree and the branch and marks the runs `cleaned`.
- Other bolts are processed independently in the same run.
- No interface or dependency changes.
