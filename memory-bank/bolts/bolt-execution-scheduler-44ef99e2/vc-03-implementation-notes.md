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
