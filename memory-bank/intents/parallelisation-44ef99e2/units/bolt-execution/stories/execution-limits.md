---
id: execution-limits
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: should
created: 2026-10-19T18:15:00.000Z
assigned_bolt: bolt-execution-scheduler-44ef99e2
implemented: true
---

# Story: execution-limits

## User Story

**As a** developer running several bolts on one machine
**I want** concurrency and resource limits read from one project settings file and applied by the scheduler
**So that** parallel bolts do not exhaust memory or overload the test runner, and I see why a bolt waits

## Acceptance Criteria

- [ ] **Given** `memory-bank/execution.yaml` with `schema: aidlc-execution/v1`, **When** it is loaded, **Then** it
  accepts `backend` (`auto|orca|subagent|session`), `max_parallel_bolts` (integer >= 1), `verifiers_per_bolt`
  (integer >= 1), `max_parallel_refuters` (integer >= 1), `min_free_memory_mb` (integer >= 0) and `tests`
  (`max_parallel_runs` integer >= 1, `max_workers` integer >= 1), and a JSON schema for it exists in
  `integrations/specsmd/src/schema/`
- [ ] **Given** the file is missing or a key is absent, **When** limits are loaded, **Then** the defaults apply:
  `backend: auto`, `max_parallel_bolts: 5`, `verifiers_per_bolt: 2`, `max_parallel_refuters: 4`,
  `min_free_memory_mb: 0` (disabled), `tests.max_parallel_runs: 1`, `tests.max_workers: 2`; the defaults are written in
  a bilingual comment block of the committed `memory-bank/execution.yaml`
- [ ] **Given** an invalid value (for example `max_parallel_bolts: 0` or an unknown key), **When** any `aidlc-run`
  command loads the file, **Then** it exits 5 naming the file, the key and the expected type
- [ ] **Given** `max_parallel_bolts: 2`, three ready independent bolts and one running bolt, **When**
  `aidlc-run next --intent <intent> --json` runs, **Then** `result.ready` holds one bolt, the other two are in
  `blocked` with reason `limit:max_parallel_bolts=2`, and `result.limits` shows the effective values and their source
  (`file` or `default`)
- [ ] **Given** `min_free_memory_mb: 4096` and an injected `MemAvailable` of 3000 MB, **When** `next` runs, **Then**
  `ready` is empty and every candidate is blocked with reason `memory:available=3000MB<4096MB`; `aidlc-run start`
  exits 3 with the same reason unless `--ignore-limits` is given, which is recorded in the run as note
  `limits-ignored`
- [ ] **Given** `max_parallel_refuters` set in both `memory-bank/execution.yaml` and `memory-bank/verification.yaml`
  (`loop.max_parallel_refuters`), **When** the gate loads its configuration, **Then** the value of
  `execution.yaml` is used and a differing value in `verification.yaml` produces a warning naming both files
- [ ] **Given** `tests.max_parallel_runs: 1` and two bolts in different worktrees that start a gate test run at the same
  time, **When** both run, **Then** the runs are serialized by a lock in the common git directory
  (`$(git rev-parse --git-common-dir)/aidlc/test-run.lock`) and vitest receives `--maxWorkers=<tests.max_workers>`;
  the wait is reported in the gate output

## Technical Notes

- Today: `loop.max_parallel_refuters: 4` in `memory-bank/verification.yaml:84`, schema
  `src/schema/verification-config.schema.json:40`, loader `src/gate/tests/config.ts:68,433`, type
  `src/gate/tests/types.ts:58`. Test commands: `memory-bank/verification.yaml:58-68`; the gate command runner reads
  `timeouts.command_ms` at every run (`verification.yaml:91-98`), the test lock follows the same per-run reading.
- Resource notes that this story replaces live only in personal memory (`requirements.md` "Observed": RAM, vitest
  flock, at most 2 verifiers).
- Locks: `withLock` in `src/shared/fs-atomic.ts:173` (stale detection `isProcessAlive` `:90`).
- `MemAvailable` from `/proc/meminfo`, read through an injectable function; on platforms without it the memory check
  is skipped with note `memory:unavailable`.
- `verifiers_per_bolt` is reported by `next`/`state` and passed in the brief; enforcement inside the verify stage
  stays with the gate and the bolt type.

## Dependencies

### Requires
- bolt-dag-plan
- backend-selection (shares the `backend` key of the same file)

### Enables
- loop-state-resume (limits snapshot)
- methodology-docs: coordinator-loop-skill, parallel-execution-guide (defaults documented)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `max_parallel_bolts` greater than the number of ready bolts | All ready bolts start; no limit reason |
| Lock holder process died | Stale lock is taken over after `isProcessAlive` fails |
| `min_free_memory_mb: 0` | Memory check disabled; no `memory` reason ever |
| YAML with a non-integer `max_parallel_bolts: "5"` | Exit 5 (type error), no coercion |
| Bolt-level override of `max_parallel_refuters` in `bolt.md` `verification:` | Still wins over the project value for that bolt, as today |

## Out of Scope

- CPU or disk limits
- Limits across intents running in the same repository
