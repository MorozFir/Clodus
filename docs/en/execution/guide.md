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
| `start <bolt-id>` | Selects the backend (section 3.3), checks the admission of the scheduler, creates the worktree and branch of an isolated bolt, writes the brief and the profile and prints the launch; `--dry-run` prints the result and creates nothing. The admission is repeated on the run state read under the run-state lock, and the run is appended in the same critical section (section 6) |
| `state --intent <id>` | Prints the recorded runs and classifies them after a restart (running, awaiting integration, ended); `--bolt <id> --set-handle <handle>` stores the worker handle of a run |
| `finish <bolt-id> --outcome <completed\|failed>` | Ends the run (coordinator only, section 4.1): for `completed` it requires a bolt record that is complete and committed on the bolt branch, appends one run record of the run, integrates an isolated bolt into the topic branch with `aidlc-git integrate --json` from the topic worktree, commits `events.jsonl` and then marks the run `integrated`; a result that is not a merge leaves the run active with the reason (section 4.2) |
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

### 4.1 Order of the completion: the worker completes, the coordinator finishes

The worker completes the record of its bolt and the coordinator ends the run:

1. The worker completes the bolt record in its own worktree (`bolt-complete.cjs`, status `complete`), commits the
   completion on the bolt branch and reports the end of the bolt.
2. The coordinator runs `aidlc-run finish <bolt-id> --outcome completed` from the topic worktree.

`finish` never runs code of the bolt worktree: it does not call `bolt-complete.cjs`, a launcher or a dist file from
there, and it neither stages nor commits in the bolt worktree. For the outcome `completed` it checks the bolt record and
refuses, naming the missing completion, when the record is not `complete` or is not committed on the bolt branch (a
record that is not committed does not reach the topic branch through the merge). `finish` called under
`AIDLC_ROLE=worker` is refused with exit `3` before the bolt record, the run state or the run records are read or
written, and `finish <bolt>` is no longer on the worker allow list of the permission profile. `aidlc-git integrate` runs
from the program of the running `aidlc-run`, with the topic worktree as working directory.

### 4.2 Outcome of the integration and run status

| Result of `aidlc-git integrate --json` | Run after `finish` | Output |
|----------------------------------------|--------------------|--------|
| Merge (including an exit `0` without a JSON line) | `finished` while `events.jsonl` is committed, then `integrated` | `integration.status` `integrated` |
| `mode: pr` (`bolt_integration: pr`) | stays `active` | The reason, the MR/PR title and body; the bolt is not taken as merged |
| Non-zero exit (conflict, refusal) | stays `active` (`finished` when a retry of an ended run fails again) | The exit code of `integrate`, the `--continue` procedure, the reason |
| Refused commit of `events.jsonl` | `finished`, not `integrated` | `events-commit` error naming the log, the step, the git command and its output; a later `finish --outcome completed` retries the commit and the integration |

The JSON `integration` block carries `status`, `mode`, `reason` and `merge_request`; the exit code of `finish` is the
exit code of `integrate`. A retried `finish` finds the run record of its run (note `run-started:<started>`) and appends
no second record. Finishes of one topic worktree run their integration one after the other under a lock in the git
common directory (`<git-common-dir>/aidlc/finish-<hash>.lock`), so parallel finishes do not interleave in the topic
worktree.

### 4.3 Named causes

The known failure classes of `start`, `finish` and `state` start with a fixed prefix and name the file, the path or the
command:

| Prefix | Cause | Exit |
|--------|-------|------|
| `bad record:` | `run-state.json` or a run record has invalid content (file, position and key are named) | `5` |
| `lock timeout:` | The run-state lock or the finish lock was not acquired in time (lock directory, holder pid and timeout are named) | `1` |
| `git failure:` | A git command failed or could not start, including `git worktree list`; for `aidlc-git bolt start` the planned branch and worktree are named, may exist and are left in place | the exit code of the command, else `3` |
| `missing worktree:` | The worktree of the bolt is not registered or absent (`start --resume`, `finish`) | `3` |

A failing rollback of a refused `start` is appended to the original message and never replaces it.

### 4.4 Delivery of the finished intent

After the last bolt is finished and `aidlc-git intent finish` has written the MR/PR file on the topic branch, the
coordinator delivers the intent according to the level (`aidlc-run autonomy get --intent <intent-id>`):

- level `autonomous`: the coordinator runs `aidlc-git publish --intent <intent-id> --confirm` and then
  `aidlc-git pr merge --intent <intent-id> --confirm` from the topic worktree. This path is allowed only for an allowed
  target (not a protected branch other than `target_branch`; `main` is denied) and from the main session; release,
  hotfix and targets in `main` stay with the developer. On any failure (push, MR/PR creation, missing suite result,
  conflict, head mismatch, red or pending CI after the wait, remote refusal) the coordinator stops, passes the failure
  report to the developer and ends the intent flow; it does not retry with other flags, force-push, rebase, close or edit
  the MR/PR, and the MR/PR stays open.
- below `autonomous` (`supervised` or `assisted`): the coordinator prints both commands for the developer and runs
  neither; the developer runs them with `!` or from the terminal. The construction agent uses the same two branches
  (see `.specsmd/aidlc/agents/construction-agent.md`, "Intent delivery").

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
finds no free slot waits and says so. Do not write polling loops or private lock files around test commands. The red,
green, stability and coverage runs of `aidlc-gate` take a slot of the same lock and pass the worker limit to vitest
(see [Verified construction loop](../verification/loop.md)).

The admission is checked twice: once before the plan, so that a refused bolt stops before the backend probe and a dry run
reports it, and once on the run state read under the run-state lock, where the run is also recorded. Two concurrent
starts at the limit therefore admit exactly one; N concurrent starts above a limit L admit exactly L.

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
reported done, and runs `cleanup` after the last one. After the last bolt and `aidlc-git intent finish`, the coordinator
delivers the finished intent as described in section 4.4: at level `autonomous` it runs `aidlc-git publish --intent
<id> --confirm` and `aidlc-git pr merge --intent <id> --confirm`, otherwise it prints both commands for the developer.

## 9. Operational notes

- The backend and the rule that selected it are read from the output of `aidlc-run start`; the session never chooses the
  backend by hand and never starts a bolt on another backend after a refusal.
- A non-zero exit of `start`: `3` the bolt cannot start or its backend is unavailable, `5` configuration error; show the
  message and wait for the developer.
- Do not read worker terminals; the question channel and the result of the run carry everything the coordinator needs.
- Worker markers and the human-only guard are described in [Human interface](human-interface.md).
- The command prefix of a subagent worker exports `AIDLC_ROLE=worker AIDLC_BACKEND=subagent AIDLC_BOLT=<bolt>`; the
  earlier prefix without `AIDLC_BOLT` is still accepted by the hook.
- Accepted limits: git hooks and repository-local git configuration of the bolt worktree apply to the git queries that
  read the bolt record, and they are written outside the worker profile; a `run-state.json` in the format of the
  unreleased runner is reported as `bad record:` and is not converted; the permission profile rule
  `Bash(export AIDLC_ROLE=worker AIDLC_BACKEND=subagent)` keeps the prefix without `AIDLC_BOLT`.

## 10. Troubleshooting

| Symptom | Cause | Action |
|---------|-------|--------|
| `rule long-bolt selects backend orca, which is unavailable` | Orca unreachable and no `subagent` fallback | Start Orca, or set `backend: session` explicitly |
| `rule flag selects backend orca, which is unavailable` | `--backend orca` with an unreachable runtime or an Orca worker as caller | Run `start` from the coordinator terminal; check `ORCA_CLI_COMMAND` |
| `the coordinator permission mode acceptEdits lets a subagent prompt` | Coordinator mode `acceptEdits` or `auto` | Change the mode, or set `accept_coordinator_prompts: true` |
| `start` refused for overlapping `owned_paths` | Another started bolt owns the same paths | Integrate that bolt first, or replan the paths |
| `cleanup` lists `worker-alive`, `dirty`, `unmerged` | The item is kept on purpose | Resolve the item and run `cleanup` again |
| `finish` refuses: record not complete or not committed | The worker did not complete and commit the bolt record | Ask the worker to run `bolt-complete.cjs` and commit it on the bolt branch, then run `finish` again |
| `finish` prints the MR/PR text and the run stays `active` | `bolt_integration: pr`, or `integrate` exited non-zero | Merge by the printed procedure (`aidlc-git integrate --continue` after a conflict), then run `finish` again |
| `finish` reports `events-commit` | `events.jsonl` could not be committed; the run is `finished`, not `integrated` | Fix the cause named in the message and run `finish --outcome completed` again |
| `finish` refused under a worker | `AIDLC_ROLE=worker` | Run `finish` from the coordinator terminal |

## 11. Related documents

- [Human interface](human-interface.md)
- [Configuration](configuration.md)
- [Process metrics](../metrics/guide.md)
- [Git workflow](../git/workflow.md)
- [Model selection](../model-selection/guide.md)
- [AI-DLC methodology](../aidlc/methodology.md)
- [Verified construction loop](../verification/loop.md)
