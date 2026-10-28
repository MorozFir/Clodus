# Parallel bolt execution

[Русский](../../ru/execution/guide.md)

## 1. Purpose

This guide describes how the bolts of an intent run in parallel: the three execution backends, how `aidlc-run` selects
one, the coordinator loop `plan` -> `next` -> `start` -> `finish` -> `cleanup`, the limits that keep the machine usable,
the permission profile of a worker, and the resume after a restart of the coordinator. Questions, decisions and
autonomy levels are described in [Human interface](human-interface.md); the keys of `memory-bank/execution.yaml` in
[Configuration](configuration.md); the process metrics in [Process metrics](../metrics/guide.md).

## 2. Components

| Component | Location | Role |
|-----------|----------|------|
| Runner | `integrations/specsmd/bin/aidlc-run` | `start`, `finish`, `plan`, `next`, `state`, `cleanup`, `ask`, `inbox`, `answer`, `autonomy`, `decide-allowed` |
| Execution settings | `memory-bank/execution.yaml` | Backend preference, limits, test concurrency, `orca_required`, subagent capabilities |
| Intent setting | key `execution.backend` in the front matter of `memory-bank/intents/<intent-id>/requirements.md` | Backend of one intent |
| Personal setting | key `executor` of `memory-bank/model-selection.local.yaml` | Backend choice of one developer (`orca` or `subagent`) |
| Loop state | `memory-bank/intents/<intent-id>/run-state.json` | One entry per run: bolt, backend, rule, worktree, branch, handle, status |
| Event log | `memory-bank/intents/<intent-id>/events.jsonl` | Questions, answers, decisions (see [Human interface](human-interface.md)) |
| Run files of a bolt | `memory-bank/bolts/<bolt-id>/run/` | `brief.md` (run brief) and `permissions.json` (permission profile) |
| Worker definition | `.claude/agents/aidlc-bolt-worker.md` | Agent type of the `subagent` backend |
| Coordinator skill | `.specsmd/aidlc/agents/construction-agent.md` | The loop for `--intent` (section "Coordinator loop") |
| Sources | `integrations/specsmd/src/run/` | `select`, `start`, `finish`, `launch`, `profile`, `orca-binary`, `execution-config`, `scheduler/`, `questions/` |

`aidlc-run` is compiled TypeScript. `npm ci` at the repository root builds `integrations/specsmd/dist/`; without it the
launcher prints `run "npm ci" at the repository root`.

## 3. Concepts

### 3.1 Roles of the terminals

The coordinator is the session that runs the loop in the coordinator terminal, on the topic branch of the intent. It
starts workers, receives their questions, records decisions and integrates finished bolts. A worker runs all stages of
one bolt in the worktree of that bolt and never opens a local question prompt. The developer talks to the coordinator
only.

### 3.2 Backends

| Backend | Where the bolt runs | Lifetime | Notes |
|---------|---------------------|----------|-------|
| `orca` | An Orca worker: its own client process in its own terminal and worktree | Survives a restart of the coordinator; visible terminal | Needs a reachable Orca runtime; required for clients without native delegation (for example `codex`) |
| `subagent` | A native delegated run of the client (executor kind `subagent`, client id `claude-code`) in its own worktree, started from the coordinator session | Ends with the coordinator process | Needs no Orca; the run returns a result to the coordinator, a question ends the turn with a `needs-decision` result and the run is continued with the answer |
| `session` | The coordinator session itself, on the topic branch | The coordinator session | Sequential; selected only by `--backend session` or an explicit setting `session`; creates no bolt branch |

Roles of a verified bolt (test author, implementer, verifiers, refuters) are spawned by the executor of the bolt as
delegated runs of the client. For a `subagent` bolt this nesting needs a spawn depth of at least 2
(`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`, default 3); when the depth is lower, the coordinator spawns the roles at the
stage boundaries of the bolt. At most 3 verifiers run at the same time (`verifiers_per_bolt`).

### 3.3 Selection order

`aidlc-run start <bolt-id>` applies the rows of the table in order; the first matching row selects the backend and its
id is recorded in the run record as `backend-rule:<rule>`.

| Order | Rule | Condition | Backend | When the backend is unavailable | Reason |
|-------|------|-----------|---------|---------------------------------|--------|
| 1 | `flag` | `--backend` is given | The flag value | `orca`, `subagent`: refused, exit `3`; `session`: always available | Explicit choice of the caller |
| 2 | `intent-setting` | `execution.backend` of the intent is `orca`, `subagent` or `session` | The intent value | Refused, exit `3` | Choice per intent; the value `auto` skips rows 2 and 4 |
| 3 | `personal-override` | `executor` of `model-selection.local.yaml` is `orca` or `subagent` | The personal value | Refused, exit `3` | Personal choice, ordered after the flag and the intent and before the project |
| 4 | `project-setting` | The intent sets no value and `backend` of `memory-bank/execution.yaml` is `orca`, `subagent` or `session` | The project value | Refused, exit `3` | Project default |
| 5 | `non-claude-client` | The client of the stage `construction.worker` is not `claude-code` | `orca` | Refused, no fallback | Only `claude-code` has the `subagent` executor kind |
| 6 | `survive-restart` | The bolt lists `survive-restart` in `orca_required` | `orca` | Refused | A `subagent` run ends with the coordinator process; an Orca worker survives it |
| 7 | `visible-terminal` | The bolt lists `visible-terminal` in `orca_required` | `orca` | Refused | Only an Orca worker has a terminal of its own |
| 8 | `long-bolt` | Bolt type `tdd-verified-construction-bolt` and (average complexity at least 2 or at least 4 stories) | `orca` | Falls back to `subagent` (rule `subagent-fallback`); refused when neither is available | Longest exposure to a restart and to the permission mode of the coordinator |
| 9 | `short-bolt` | Every other bolt | `subagent` | Falls back to `orca`; refused when neither is available, the message names `--backend session` as the explicit alternative | Bounded run that returns to the coordinator and can be continued with an answer |

The `auto` value of a setting matches no setting row. `session` is never chosen by rows 5 to 9. A forced `orca` with
Orca unreachable (or with the caller being an Orca worker) is refused with exit `3` and a message that names the rule
and the reason.

Availability of the backends:

- `orca` is available when the Orca binary answers `status --json` with a reachable runtime and the caller is not
  itself an Orca worker (a worker marker `AIDLC_ROLE`, or a live dispatch of the calling terminal). A failure of the
  resolved binary is reported; no other binary is tried.
- `subagent` is available when the client is `claude-code`, the model of the assignment is accepted natively, and the
  coordinator permission mode is not `acceptEdits` or `auto` (modes in which a subagent may prompt in the coordinator
  terminal). `--coordinator-mode <mode>` passes the mode; `accept_coordinator_prompts: true` in
  `memory-bank/execution.yaml` accepts it.

### 3.4 Orca binary resolution

Every Orca call of the toolkit takes its program from one resolver: the trimmed environment variable `ORCA_CLI_COMMAND`
when it is non-empty (one executable, never split); else `orca-dev` when `ORCA_DEV_REPO_ROOT` is set; else `orca`
inside an Orca terminal (`ORCA_TERMINAL_HANDLE` is set) and `orca-ide` outside it on Linux, because a bare `orca`
there is the screen reader; else `orca`.

### 3.5 Owned paths and overlap

Each bolt lists `owned_paths` in `bolt.md`. The scheduler refuses to start a bolt whose patterns overlap the patterns of
a started bolt that is not integrated yet, and `next` shows the pair that conflicts. The overlap rule is never lifted by
a limit override.

### 3.6 Permission profile and escalation

`aidlc-run start` writes `memory-bank/bolts/<bolt-id>/run/permissions.json`: `allow` rules for the toolkit launchers,
read-only shell commands, local git commands and writes inside the paths of the bolt, `deny` rules for everything that
records a human decision or starts bolts, the gate-owned files of `verification/`, and the mode `dontAsk`. A command
outside the profile is denied instead of prompting. The worker does not work around a denial: it raises the denied
action as a question with `aidlc-run ask` (kind `procedural` or the matching kind) and waits for the answer.

## 4. The coordinator loop

```text
aidlc-run state --intent <intent-id>     # restart: recorded state first
aidlc-run inbox --intent <intent-id>     # restart: pending questions before any start
aidlc-run plan --intent <intent-id>      # DAG of the planned bolts
aidlc-run next --intent <intent-id>      # ready bolts, with the reasons for blocked ones
aidlc-run start <bolt-id>                # for every ready bolt, up to max_parallel_bolts
aidlc-run inbox --intent <intent-id> --wait   # wait for questions and worker events
aidlc-run finish <bolt-id> --outcome completed
aidlc-run cleanup --intent <intent-id>   # when no bolt is left
```

| Command | Effect |
|---------|--------|
| `plan --intent <id>` | Builds the dependency graph of the bolts from `requires_bolts` and prints the waves; a cycle is refused |
| `next --intent <id>` | Lists the bolts that can start now and, for the others, the reasons: unmet dependency, overlapping `owned_paths`, `max_parallel_bolts`, free memory |
| `start <bolt-id>` | Selects the backend (section 3.3), checks the admission of the scheduler, creates the worktree and branch of an isolated bolt, writes the brief and the profile and prints the launch; `--dry-run` prints the result and creates nothing |
| `state --intent <id>` | Prints the recorded runs and classifies them after a restart (running, awaiting integration, ended); `--bolt <id> --set-handle <handle>` stores the worker handle of a run |
| `finish <bolt-id> --outcome <completed\|failed>` | Ends the run: appends the run record with the backend and the rule, integrates an isolated bolt into the topic branch with `aidlc-git integrate` from the topic worktree, marks the run integrated and commits `events.jsonl`; an integration conflict leaves the run finished and not integrated and prints the continue procedure |
| `cleanup --intent <id>` | Stops the Orca workers of ended runs, removes their worktrees and deletes their merged branches; a run that is still running, a dirty worktree, an unmerged or checked-out branch and a worker that cannot be stopped are kept and listed |

A bolt run on the topic branch (backend `session`) needs no integration. Sync of the topic branch with the target
branch is described in [Git workflow](../git/workflow.md), section 6.5.

Example with two independent bolts `indexer-core-chunking-87d7fac1` and `indexer-cli-flags-87d7fac1` and one bolt
`indexer-docs-usage-87d7fac1` that requires both:

```sh
aidlc-run plan --intent rag-indexing-87d7fac1     # wave 1: the two independent bolts; wave 2: the dependent bolt
aidlc-run next --intent rag-indexing-87d7fac1     # ready: the two independent bolts; blocked: the dependent bolt, unmet dependency
aidlc-run start indexer-core-chunking-87d7fac1
aidlc-run start indexer-cli-flags-87d7fac1
aidlc-run inbox --intent rag-indexing-87d7fac1 --wait
aidlc-run finish indexer-core-chunking-87d7fac1 --outcome completed
aidlc-run finish indexer-cli-flags-87d7fac1 --outcome completed
aidlc-run next --intent rag-indexing-87d7fac1     # ready: indexer-docs-usage-87d7fac1
```

`finish` is run only after the worker reported the end of its bolt; the exact output of each command comes from its
`--json` result.

## 5. Stage delegation

A worker runs the whole bolt, so the stages of the bolt are not delegated one by one by the session any more. The model
of the worker comes from the stage `construction.worker` (standard tier, effort `medium` by default); the roles that the
worker spawns resolve their own stages. [Model selection](../model-selection/guide.md), section 7, describes the
reconciliation.

## 6. Limits

The scheduler reads `memory-bank/execution.yaml` (see [Configuration](configuration.md)). `start` is refused (exit `3`)
when `max_parallel_bolts` bolts are already started and not integrated, when the free memory is below
`min_free_memory_mb`, when the `owned_paths` overlap, or when a dependency is not integrated. Test runs of all worktrees
of the repository share the slots of `tests.max_parallel_runs` and use `tests.max_workers` workers per run; a run that
finds no free slot waits and says so. Do not write polling loops or private lock files around test commands.

## 7. Resume after a restart

All state of the loop is on disk. After a restart of the coordinator:

1. `aidlc-run state --intent <intent-id>` prints the runs and their classification.
2. `aidlc-run inbox --intent <intent-id>` lists the questions that arrived meanwhile and the answers whose delivery did
   not finish (`--undelivered`).
3. A run of a bolt whose worktree is still registered in `git worktree list` is continued with
   `aidlc-run start <bolt-id> --resume`; a `subagent` run that ended with the coordinator is continued from the files in
   its worktree, an Orca worker needs no restart.
4. `aidlc-run next` continues the loop.

## 8. Example

A coordinator runs the intent `rag-indexing-87d7fac1` with `backend: auto` and the level `autonomous`. `next` returns the
two independent bolts; `start` selects `subagent` by rule `short-bolt` for the first and `orca` by rule `long-bolt` for
the second (it has a `tdd-verified-construction-bolt` type and 5 stories). The coordinator waits in `inbox --wait`,
answers the checkpoints that the level delegates, asks the developer for the rest, runs `finish` for each bolt as it is
reported done, and runs `cleanup` after the last one. The developer pushes the topic branch and creates the MR/PR.

## 9. Operational notes

- The backend and the rule that selected it are read from the output of `aidlc-run start`; the session never chooses the
  backend by hand and never starts a bolt on another backend after a refusal.
- A non-zero exit of `start`: `3` the bolt cannot start or its backend is unavailable, `5` configuration error; show the
  message and wait for the developer.
- Do not read worker terminals; the question channel and the result of the run carry everything the coordinator needs.
- Worker markers and the human-only guard are described in [Human interface](human-interface.md).

## 10. Troubleshooting

| Symptom | Cause | Action |
|---------|-------|--------|
| `rule long-bolt selects backend orca, which is unavailable` | Orca unreachable and no `subagent` fallback | Start Orca, or set `backend: session` explicitly |
| `rule flag selects backend orca, which is unavailable` | `--backend orca` with an unreachable runtime or an Orca worker as caller | Run `start` from the coordinator terminal; check `ORCA_CLI_COMMAND` |
| `the coordinator permission mode acceptEdits lets a subagent prompt` | Coordinator mode `acceptEdits` or `auto` | Change the mode, or set `accept_coordinator_prompts: true` |
| `start` refused for overlapping `owned_paths` | Another started bolt owns the same paths | Integrate that bolt first, or replan the paths |
| `cleanup` lists `worker-alive`, `dirty`, `unmerged` | The item is kept on purpose | Resolve the item and run `cleanup` again |

## 11. Related documents

- [Human interface](human-interface.md)
- [Configuration](configuration.md)
- [Process metrics](../metrics/guide.md)
- [Git workflow](../git/workflow.md)
- [Model selection](../model-selection/guide.md)
- [AI-DLC methodology](../aidlc/methodology.md)
- [Verified construction loop](../verification/loop.md)
