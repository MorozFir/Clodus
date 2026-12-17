---
id: bolt-runner-contract
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: bolt-execution-runner-44ef99e2
implemented: true
---

# Story: bolt-runner-contract

## User Story

**As a** coordinator session
**I want** one command that prepares a bolt run on the selected backend and prints exactly what I must execute
**So that** a bolt runs the same way in an Orca worker or a background subagent, and every run is recorded

## Acceptance Criteria

- [ ] **Given** the package `integrations/specsmd`, **When** it is built, **Then** `integrations/specsmd/bin/aidlc-run`
  (launcher of the same form as `bin/aidlc-models`), `src/bin/aidlc-run.ts` and the `package.json` bin entry
  `"aidlc-run": "dist/bin/aidlc-run.js"` exist, and `aidlc-run --help` lists `start` and `finish` plus the commands
  `ask`, `inbox`, `answer`, `autonomy`, which exit 1 with `aidlc-run <command>: not implemented (unit human-interface)`
  until that unit replaces them
- [ ] **Given** a planned bolt of the intent whose `requires_bolts` are integrated, **When**
  `aidlc-run start <bolt-id> --backend orca --json` runs, **Then** it exits 0 and `result` holds `bolt`, `backend:
  "orca"`, `rule`, `model`, `effort`, `worktree` (absolute), `branch`, `brief` (absolute path of
  `memory-bank/bolts/<bolt-id>/run/brief.md`), `permission_profile` (path), and `launch.argv` whose first element is
  the binary from `orca-binary-resolution`, which contains `orchestration worker-start --worktree path:<worktree>` (never
  `--worktree current`) and `--spec <brief>`, and which has one value per element
- [ ] **Given** the same bolt, **When** `aidlc-run start <bolt-id> --backend subagent --json` runs, **Then** `result`
  holds `spawn` with `agent_type`, `model`, `effort` (or `null`), `run_in_background: true`, `isolation` and `workdir`
  as decided in `memory-bank/bolts/bolt-execution-spike-44ef99e2/decision-table.md`, `prompt_file` (the brief) and
  `description`; no process is started by the command
- [ ] **Given** a started run, **When** the brief is read, **Then** it contains the bolt id, the worktree path, the
  bolt type and stories, the stage-by-stage instructions of the bolt type, the rule that every question or out-of-profile
  action goes to the coordinator (never a local prompt), and the worker marker: Orca workers run with
  `AIDLC_ROLE=worker` in their environment (delivered by the mechanism confirmed in `evidence/orca-worker-start.md`),
  subagent workers are identified by the hook input `agent_id`
- [ ] **Given** a bolt id that does not exist, a bolt whose status is not `planned`, or a bolt with a required bolt that
  is not integrated, **When** `aidlc-run start` runs, **Then** it exits 3 with the reason (unknown bolt, status, or the
  list of missing bolts), creates no worktree or branch, and writes no run state
- [ ] **Given** `--dry-run`, **When** `aidlc-run start` runs, **Then** it prints the same `result` with
  `dry_run: true` and creates no worktree, branch, brief, profile file or run state
- [ ] **Given** a run started by `aidlc-run start`, **When** `aidlc-run finish <bolt-id> --outcome completed|failed
  [--orca-dispatch <id>] [--observed-model <model>]` runs, **Then** exactly one `aidlc-model-run/v1` line is appended to
  `memory-bank/bolts/<bolt-id>/model-runs.jsonl` with `executor` equal to the backend, `outcome` as given and a note
  `backend-rule:<rule>`, and the run is marked ended in the loop state; a second `finish` for the same run exits 3
- [ ] **Given** `.specsmd/aidlc/model-catalog.yaml`, **When** a whole-bolt worker is started, **Then** its model and effort resolve from the stage key `construction.worker`, added to the catalogue by this bolt (CP3 decision 13)

## Technical Notes

- New module `integrations/specsmd/src/run/` (commands, contract types, brief rendering); CLI wiring via
  `integrations/specsmd/src/shared/cli.ts` `CommandSpec` as in `src/models/delegate/command.ts:26-80`.
- Exit codes from `integrations/specsmd/src/shared/exit-codes.ts` (`GATE_EXIT`: 2 usage, 3 refusal, 5 configuration);
  `DelegationError` (exit 3) in `src/models/delegate/types.ts:63-70` is the precedent.
- Model and effort: through `resolveForCommand` (`src/models/cli/resolve.ts`) for the worker stage key; the catalogue
  has no bolt-level key today (`.specsmd/aidlc/model-catalog.yaml:26-55`), so the bolt adds one (proposed
  `construction.worker`) or maps the bolt type to an existing key; decide at the plan stage and record it.
- Worktree and branch come from `aidlc-git bolt start` of the git model (`bolt/<bolt-id>`, story
  `short-bolt-branches`); the runner never names branches itself. Dependency refusal today:
  `src/git/commands/start.ts:263-308,403-408`.
- Run records: `RunRecord` in `src/models/runs/types.ts:30-56`, path `src/models/runs/log.ts:396-397`; reuse the append
  function of `aidlc-models record`, do not write a second log format.
- The Orca argv replaces `orcaLaunchArgs` (`src/models/delegate/orca.ts:29-48`, `--worktree current`); value checks
  of `checkLaunchValue` (`orca.ts:17-23`) still apply.
- Loop state: this story introduces `memory-bank/intents/<intent>/run-state.json` with the run entry written by `start`
  and closed by `finish`; `loop-state-resume` (scheduler bolt) adds `state`, handles, resume and `cleanup` on the same
  file and schema.
- The command never spawns a subagent (only the coordinator session can call the Agent tool) and never runs the Orca
  argv; the coordinator executes `launch.argv` or `spawn` (unit constraint).

## Dependencies

### Requires
- subagent-backend-capabilities
- orca-backend-capabilities
- backend-decision-rules
- git-model: short-bolt-branches (bolt branch and worktree creation)

### Enables
- backend-selection
- worker-permission-profile
- loop-state-resume
- human-interface: question-event-log, orca-question-bridge, subagent-needs-decision, worker-human-only-guard,
  autonomy-level-setting (replaces the `autonomy` stub)
- methodology-docs: coordinator-loop-skill

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Bolt already running (run in loop state without `ended`) | Exit 3 "bolt <id> is already running", nothing created |
| Brief path with spaces | Single argv element, no shell quoting needed |
| Model id starting with `-` or with shell metacharacters | Exit 5 as in `checkLaunchValue` |
| `aidlc-git bolt start` fails after the brief was written | Brief, profile and run state are rolled back; exit code of the git step is reported |
| `finish` for a bolt that was never started | Exit 3, no run record written |
| `finish --outcome` with an unknown value | Exit 2 (usage) |

## Out of Scope

- Choice of the backend when `--backend` is absent (story `backend-selection`)
- Content of the permission profile (story `worker-permission-profile`)
- Scheduling several bolts (stories `bolt-dag-plan`, `execution-limits`, `loop-state-resume`)
- Question routing behind `ask`, `inbox`, `answer` and the autonomy logic (unit `human-interface`)
