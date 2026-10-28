---
stage: plan
bolt: bolt-execution-runner-44ef99e2
created: 2026-10-20T13:40:00Z
---

# Plan - bolt-execution (runner)

## Objective

Deliver `aidlc-run` with the runner contract (`start`, `finish`), backend selection by the ordered decision table with a
recorded rule, the single Orca binary resolver and probe, worker permission profiles enforced without prompts with
escalation events, and one execution model that replaces stage-level `aidlc-models delegate`. Also wire
`aidlc-run autonomy get|set` and `decide-allowed` to the autonomy module, register the scheduler and question stubs, and
close the six findings deferred to this bolt (gate-level refusal of human decisions under `AIDLC_ROLE=worker`, trusted
level source, launcher forms in `decide-allowed`, budget raises below `autonomous`, fail-closed bolt state, escalation
event fields). Stories: bolt-runner-contract, backend-selection, orca-binary-resolution, worker-permission-profile,
stage-delegation-reconcile (FR-2, FR-3, FR-7; FR-9 hardening).

Binding inputs: spike report, `decision-table.md` and evidence of `bolt-execution-spike-44ef99e2`,
`research/backend-decision-table.md`, CP3 decisions 6, 11, 13, 14 (`inception-log.md`), the probe of this bolt
(`probes/two-step-launch.log`, run by the coordinator at depth 0, 2026-10-20T13:19Z: both the two-step launch and the
settings-local launch start a worker whose Bash and hooks see `AIDLC_ROLE=worker` under `dontAsk`).

## Criteria

Copied verbatim from the story files; edge cases from the "Edge Cases" tables as `#EC-<n>`. Plan criteria `runner-plan#PC-<n>`
carry the deferred findings and the decisions this plan adds (each names its source).

### bolt-runner-contract

- `bolt-runner-contract#AC-1`: **Given** the package `integrations/specsmd`, **When** it is built, **Then** `integrations/specsmd/bin/aidlc-run` (launcher of the same form as `bin/aidlc-models`), `src/bin/aidlc-run.ts` and the `package.json` bin entry `"aidlc-run": "dist/bin/aidlc-run.js"` exist, and `aidlc-run --help` lists `start` and `finish` plus the commands `ask`, `inbox`, `answer`, `autonomy`, which exit 1 with `aidlc-run <command>: not implemented (unit human-interface)` until that unit replaces them
- `bolt-runner-contract#AC-2`: **Given** a planned bolt of the intent whose `requires_bolts` are integrated, **When** `aidlc-run start <bolt-id> --backend orca --json` runs, **Then** it exits 0 and `result` holds `bolt`, `backend: "orca"`, `rule`, `model`, `effort`, `worktree` (absolute), `branch`, `brief` (absolute path of `memory-bank/bolts/<bolt-id>/run/brief.md`), `permission_profile` (path), and `launch.argv` whose first element is the binary from `orca-binary-resolution`, which contains `orchestration worker-start --worktree path:<worktree>` (never `--worktree current`) and `--spec <brief>`, and which has one value per element
- `bolt-runner-contract#AC-3`: **Given** the same bolt, **When** `aidlc-run start <bolt-id> --backend subagent --json` runs, **Then** `result` holds `spawn` with `agent_type`, `model`, `effort` (or `null`), `run_in_background: true`, `isolation` and `workdir` as decided in `memory-bank/bolts/bolt-execution-spike-44ef99e2/decision-table.md`, `prompt_file` (the brief) and `description`; no process is started by the command
- `bolt-runner-contract#AC-4`: **Given** a started run, **When** the brief is read, **Then** it contains the bolt id, the worktree path, the bolt type and stories, the stage-by-stage instructions of the bolt type, the rule that every question or out-of-profile action goes to the coordinator (never a local prompt), and the worker marker: Orca workers run with `AIDLC_ROLE=worker` in their environment (delivered by the mechanism confirmed in `evidence/orca-worker-start.md`), subagent workers are identified by the hook input `agent_id`
- `bolt-runner-contract#AC-5`: **Given** a bolt id that does not exist, a bolt whose status is not `planned`, or a bolt with a required bolt that is not integrated, **When** `aidlc-run start` runs, **Then** it exits 3 with the reason (unknown bolt, status, or the list of missing bolts), creates no worktree or branch, and writes no run state
- `bolt-runner-contract#AC-6`: **Given** `--dry-run`, **When** `aidlc-run start` runs, **Then** it prints the same `result` with `dry_run: true` and creates no worktree, branch, brief, profile file or run state
- `bolt-runner-contract#AC-7`: **Given** a run started by `aidlc-run start`, **When** `aidlc-run finish <bolt-id> --outcome completed|failed [--orca-dispatch <id>] [--observed-model <model>]` runs, **Then** exactly one `aidlc-model-run/v1` line is appended to `memory-bank/bolts/<bolt-id>/model-runs.jsonl` with `executor` equal to the backend, `outcome` as given and a note `backend-rule:<rule>`, and the run is marked ended in the loop state; a second `finish` for the same run exits 3
- `bolt-runner-contract#AC-8`: **Given** `.specsmd/aidlc/model-catalog.yaml`, **When** a whole-bolt worker is started, **Then** its model and effort resolve from the stage key `construction.worker`, added to the catalogue by this bolt (CP3 decision 13)
- `bolt-runner-contract#EC-1`: Bolt already running (run in loop state without `ended`) -> Exit 3 "bolt <id> is already running", nothing created
- `bolt-runner-contract#EC-2`: Brief path with spaces -> Single argv element, no shell quoting needed
- `bolt-runner-contract#EC-3`: Model id starting with `-` or with shell metacharacters -> Exit 5 as in `checkLaunchValue`
- `bolt-runner-contract#EC-4`: `aidlc-git bolt start` fails after the brief was written -> Brief, profile and run state are rolled back; exit code of the git step is reported
- `bolt-runner-contract#EC-5`: `finish` for a bolt that was never started -> Exit 3, no run record written
- `bolt-runner-contract#EC-6`: `finish --outcome` with an unknown value -> Exit 2 (usage)

### backend-selection

- `backend-selection#AC-1`: **Given** no `--backend` flag, **When** `aidlc-run start <bolt-id> --json` runs, **Then** the backend is the first match of: (1) the intent setting `execution.backend` in the frontmatter of `memory-bank/intents/<intent>/requirements.md`, (2) the project setting `backend` in `memory-bank/execution.yaml`, (3) when the setting is absent or `auto`, the rules of `decision-table.md` in order, where a rule that selects `orca` applies only when the Orca probe succeeds, (4) `subagent`; and `result.rule` is one of `flag`, `intent-setting`, `project-setting`, a decision-table rule id, or `subagent-fallback`
- `backend-selection#AC-2`: **Given** `--backend orca|subagent|session`, **When** `aidlc-run start` runs, **Then** that backend is used and `result.rule` is `flag`; `session` is selected only by the flag or by an explicit setting, never by step (3) or (4)
- `backend-selection#AC-3`: **Given** `orca` is forced (flag or setting) and the Orca probe fails, **When** `aidlc-run start` runs, **Then** it exits 3 with the probe notes (for example `orca unreachable: binary not found`) and creates nothing; with no forced backend and a failed probe the run proceeds on `subagent` with `result.rule: "subagent-fallback"` and the probe notes in `result.notes`
- `backend-selection#AC-4`: **Given** `subagent` is forced or selected and the client of the assignment is not `claude-code` (the catalogue client has no `subagent` executor kind, `.specsmd/aidlc/model-catalog.yaml:13-24`), **When** `aidlc-run start` runs, **Then** it exits 3 naming the client; a decision-table rule `non-claude-client` selects `orca` instead
- `backend-selection#AC-5`: **Given** an intent setting with a value outside `auto|orca|subagent|session`, **When** `aidlc-run start` runs, **Then** it exits 5 naming the file and the key, and no fallback to the project setting happens
- `backend-selection#AC-6`: **Given** any started run, **When** the run record is written by `aidlc-run finish`, **Then** it carries the backend in `executor` and the rule in the note `backend-rule:<rule>`, so `aidlc-models report` and `aidlc-metrics` can group runs by rule
- `backend-selection#AC-7`: **Given** a fixture with Orca reachable and one with Orca unreachable (probe injected, no real Orca), **When** the same plan of bolts is started with `backend: auto`, **Then** the tests show the backend and rule of each bolt for both fixtures, and the Orca probe is executed at most once per `aidlc-run start` invocation
- `backend-selection#EC-1`: Intent setting `auto`, project setting `orca` -> Intent `auto` wins: decision-table rules apply, rule id reported
- `backend-selection#EC-2`: `memory-bank/execution.yaml` missing -> Treated as `backend: auto`
- `backend-selection#EC-3`: Probe times out (5 s) -> Probe failed; reason `timed out after 5000 ms` in notes
- `backend-selection#EC-4`: Decision-table rule selects `orca` for a non-Claude client and Orca is unreachable -> Exit 3 with rule `non-claude-client`
- `backend-selection#EC-5`: `--dry-run` with Orca reachable -> Probe runs; nothing is created

### orca-binary-resolution

- `orca-binary-resolution#AC-1`: **Given** `ORCA_CLI_COMMAND` set to a non-empty value, **When** the binary is resolved, **Then** the result is that value, whatever the other variables are
- `orca-binary-resolution#AC-2`: **Given** `ORCA_CLI_COMMAND` unset and `ORCA_DEV_REPO_ROOT` set, **When** the binary is resolved, **Then** the result is `orca-dev`
- `orca-binary-resolution#AC-3`: **Given** Linux, neither variable set, and no Orca-terminal marker in the environment (the variable confirmed in `evidence/orca-binary.md`), **When** the binary is resolved, **Then** the result is `orca-ide`; with the marker set the result is `orca`; on a non-Linux platform without the variables the result is `orca`
- `orca-binary-resolution#AC-4`: **Given** a test `PATH` containing a fake executable named `orca` that writes a marker file, and an environment without `ORCA_*` variables on Linux, **When** `probeOrca` and `aidlc-run start --backend orca --dry-run` run, **Then** the marker file is not created and `launch.argv[0]` is `orca-ide`
- `orca-binary-resolution#AC-5`: **Given** the resolved binary is missing from `PATH`, **When** the probe runs, **Then** it returns unreachable with the note `orca unreachable: <binary> not found` and no other binary is tried
- `orca-binary-resolution#AC-6`: **Given** the source tree `integrations/specsmd/src`, **When** a test scans production files (not `*.test.ts`) for a string literal `"orca"` used as `argv[0]` of `exec` or of a launch array, **Then** none remains; every call takes the binary from the single resolver function
- `orca-binary-resolution#EC-1`: `ORCA_CLI_COMMAND` set to an empty string -> Treated as unset
- `orca-binary-resolution#EC-2`: `ORCA_CLI_COMMAND` with surrounding whitespace -> Trimmed
- `orca-binary-resolution#EC-3`: Resolved binary exists but exits non-zero -> Probe unreachable with the exit status; no fall-through
- `orca-binary-resolution#EC-4`: Running inside an Orca terminal on Linux -> `orca` is used (marker present)
- `orca-binary-resolution#EC-5`: WSL session -> `ORCA_CLI_COMMAND` exported by Orca is used

### worker-permission-profile

- `worker-permission-profile#AC-1`: **Given** a bolt of type `simple-construction-bolt`, `ddd-construction-bolt`, `spike-bolt` or `tdd-verified-construction-bolt`, **When** `aidlc-run start <bolt-id>` runs (not `--dry-run`), **Then** `memory-bank/bolts/<bolt-id>/run/permissions.json` is written in the Claude Code settings form confirmed by the spike (`permissions.allow`, `permissions.deny`, the permission mode under which a non-allowed call is denied without a prompt) and `result.permission_profile` points to it
- `worker-permission-profile#AC-2`: **Given** the profile of a bolt, **When** it is read, **Then** writes are allowed only inside the bolt worktree for the paths of the bolt (`memory-bank/bolts/<bolt-id>/`, the `owned_paths`, the unit directory, as computed by `stagePaths`), commands are allowed for the build, typecheck, lint and test argv of `memory-bank/verification.yaml`, `aidlc-git`, `aidlc-gate`, `aidlc-models`, `aidlc-run ask|finish`, `git add|commit|status|diff|log` in the worktree; and `git push`, `gh`, the human-only `aidlc-gate` commands and any write outside the worktree are in `deny`
- `worker-permission-profile#AC-3`: **Given** an Orca worker launched from `launch.argv`, **When** the launch is inspected, **Then** the argv or the worker environment carries the profile (for example `--settings <permissions.json>`) and `AIDLC_ROLE=worker`, by the mechanism recorded in `evidence/orca-worker-start.md`; for a subagent worker the `spawn` spec carries the agent type whose definition sets `tools` and `permissionMode` as recorded in `evidence/subagent-permissions.md`
- `worker-permission-profile#AC-4`: **Given** the `PreToolUse` hook in a worker (hook input with `agent_id` of a bolt worker, or `AIDLC_ROLE=worker` in the hook environment), **When** a tool call falls outside the profile of the active bolt, **Then** `aidlc-hook pre-tool-use` returns `permissionDecision: "deny"` (never `"ask"`) with a reason that names the action, the profile and the instruction to escalate through the coordinator
- `worker-permission-profile#AC-5`: **Given** such a denied call, **When** the hook returns, **Then** one line `{"kind":"escalation","bolt":<id>,"stage":<stage or null>,"action":<tool and summarized input>,"reason":<text>,"ts":<ISO>}` is appended to `memory-bank/intents/<intent>/events.jsonl` under a lock, and `aidlc-run inbox` (when implemented by `human-interface`) shows it in the coordinator terminal
- `worker-permission-profile#AC-6`: **Given** a worker-marked hook call for any other reason that today yields a prompt, **When** the hook runs, **Then** no code path of `aidlc-hook` returns `"ask"` for a worker (test over every rule module with a worker caller)
- `worker-permission-profile#AC-7`: **Given** a fixture bolt of each type run in tests with a fake worker that issues the commands of its stages, **When** the profile is applied, **Then** every command of the stage is allowed and the out-of-profile probe (`git push origin HEAD`) is denied with an escalation line
- `worker-permission-profile#EC-1`: Bolt without `owned_paths` -> Profile allows only the bolt directory and unit directory; code writes escalate
- `worker-permission-profile#EC-2`: `owned_paths` entry with `..` or an absolute path -> `aidlc-run start` exits 3 (same rule as `toPathspec`)
- `worker-permission-profile#EC-3`: Event log locked by another writer longer than the lock timeout -> Hook still denies; the escalation text goes to stderr of the hook and the deny reason
- `worker-permission-profile#EC-4`: Coordinator session (no worker marker) -> Profile rules do not apply; current hook behavior unchanged
- `worker-permission-profile#EC-5`: Read-only verification role inside a worker -> Existing role rules of `path-rules.ts` apply in addition to the profile

### stage-delegation-reconcile

- `stage-delegation-reconcile#AC-1`: **Given** the bolt, **When** its plan stage ends, **Then** `memory-bank/bolts/bolt-execution-runner-44ef99e2/` holds a decision record that states the single model (the bolt is the unit given to a worker; stages run inside the worker; which stage-level delegations remain, if any) and, for `aidlc-models delegate`, one of: kept as a stage-scoped front end of the runner's selection, or removed
- `stage-delegation-reconcile#AC-2`: **Given** the production sources of `integrations/specsmd/src`, **When** they are searched, **Then** there is one Orca probe function, one backend selection function and one Orca launch-argv builder, used by both `aidlc-run start` and (if kept) `aidlc-models delegate`; `src/models/delegate/executor.ts` and `src/models/delegate/orca.ts` no longer hold their own copies
- `stage-delegation-reconcile#AC-3`: **Given** any launch argv the toolkit produces, **When** it is inspected in tests, **Then** it never contains `--worktree current`; a stage-level Orca launch (if kept) names the bolt worktree as `path:<absolute path>`
- `stage-delegation-reconcile#AC-4`: **Given** `aidlc-models delegate` is kept, **When** `aidlc-models delegate --stage <key> --bolt <id> --dry-run --json` runs for the same inputs as `aidlc-run start`, **Then** the backend and rule match the runner's for that stage and the result carries `rule`; given it is removed, **When** `aidlc-models --help` runs, **Then** `delegate` is not listed and its tests (`command.test.ts`, `delegate-extra.test.ts`, `executor.test.ts`, `orca.test.ts`) are removed or moved to `src/run/`
- `stage-delegation-reconcile#AC-5`: **Given** the skill and bolt-type texts, **When** `.specsmd/aidlc/skills/construction/bolt-start.md` (section "Choose the Executor", lines 174-233) and `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` (executor note, lines 182-185) are read, **Then** they describe the one model and the commands that implement it, with no reference to a removed command
- `stage-delegation-reconcile#AC-6`: **Given** `src/hook/agent-rules.ts`, which imports `nativeModelPattern` from the delegate module (`:6`), **When** the delegate module is changed, **Then** the hook still forces the resolved model and effort of `aidlc-*` roles and its existing tests pass unchanged
- `stage-delegation-reconcile#AC-7`: **Given** the personal setting `executor` in `memory-bank/model-selection.local.yaml`, **When** a backend is selected, **Then** it acts as a personal override of the backend preference (`orca` or `subagent`) between the intent setting and `execution.yaml`, and the selection reports rule `personal-override` (CP3 decision 14)
- `stage-delegation-reconcile#EC-1`: Existing `model-runs.jsonl` lines written by the stage path -> Still readable by `aidlc-models report` (schema unchanged)
- `stage-delegation-reconcile#EC-2`: `model-selection.local.yaml` with `executor: orca` after the change -> Honoured per the decision record or rejected with exit 5 and a migration hint, never silently ignored
- `stage-delegation-reconcile#EC-3`: Verification role run through Orca (`executor: orca` today) -> Covered by the decision record; either the runner path or removal with a documented replacement

### runner-plan (deferred findings and plan decisions)

- `runner-plan#PC-1` (deferred finding 1; f-fc28115d103a, f-11214ba1099d, f-42ff26b7e693, f-be8eb5d37d4d,
  f-03d51c139a11, f-fac8eb31064e): **Given** a process whose environment has `AIDLC_ROLE` non-empty and not exactly
  `coordinator`, **When** `aidlc-gate` runs `checkpoint`, `resume` (any form), `abort`, `budget`, `finding accept`,
  `conflict resolve`, `lock --upstream`, or any command with `--approved-by` or `--decided-by`, **Then** it exits 3
  before reading or writing any state, with a reason naming the command and the worker role, and the state files are
  unchanged; the refusal is independent of how the process was started (pipe into `sh`, `xargs`, `coproc`/`trap`, zsh
  glob forms, `bash -c` launcher strings, `ssh`), shown by tests that start the gate through each form with the worker
  environment. Non-decision gate commands (`status`, `red`, `green`, `lock` without `--upstream`, `conflict` raise,
  `ingest`, `report`) keep working for workers.
- `runner-plan#PC-2` (deferred finding 1, `aidlc-run` part): **Given** the worker environment of PC-1, **When**
  `aidlc-run autonomy set` (any level, any scope) or `aidlc-run answer` runs, **Then** it exits 3 with the same
  reason; `aidlc-run autonomy get`, `decide-allowed`, `ask`, `inbox`, `finish` are not refused by the role.
- `runner-plan#PC-3` (deferred finding 1, residual risk): **Given** a worker-marked hook call (`AIDLC_ROLE` worker
  value or `agent_id`), **When** the Bash command removes or overrides the worker marker (`unset AIDLC_ROLE`,
  `env -u`/`--unset`, `env -i`/`--ignore-environment`, an assignment or `export` of `AIDLC_ROLE`, `AIDLC_BOLT` or
  `AIDLC_COORDINATOR_ROOT`, `export -n`), **Then** `aidlc-hook pre-tool-use` denies it with a reason that names the
  marker; the remaining risk (a program that edits its own environment, for example an interpreter one-liner) is
  recorded in `vc-03-implementation-notes.md` and in the decision record.
- `runner-plan#PC-4` (deferred finding 1, subagent marker): **Given** a Bash call of a subagent bolt worker (hook input
  `agent_type: aidlc-bolt-worker`), **When** the command does not start with the literal prefix
  `export AIDLC_ROLE=worker; cd <bolt worktree> && ` of a running subagent run in `run-state.json`, **Then** the hook
  denies it with the required prefix in the reason; with the prefix, the gate refusal of PC-1 applies to every process
  the command starts (subagents share the coordinator process environment, `evidence/subagent-hook-input.md`).
- `runner-plan#PC-5` (deferred finding 2; f-ece85859884b): **Given** `aidlc-gate` (decision authorisation) or
  `aidlc-run decide-allowed` running in a bolt worktree (current branch `bolt/<bolt-id>`), **When** the autonomy level
  and `topic_worktree` of the intent are resolved, **Then** they are read from the topic: the topic branch and topic
  worktree from `requirements.md` at the gate state's `base_commit` (`git show`), the level from that topic worktree
  when `git worktree list --porcelain` shows it checked out on the topic branch, else from `git show <topic
  branch>:memory-bank/intents/<intent>/requirements.md`; a worker edit of `requirements.md` or `memory-bank/autonomy.yaml`
  in the bolt worktree does not change the level; any inconsistency (missing base, branch mismatch, unreadable file)
  makes every decision `human` (fail closed) with a reason naming the source.
- `runner-plan#PC-6` (deferred finding 3; f-819e6ee46a49): **Given** `decide-allowed --command "<line>"` where the
  line runs a human-decision command through a launcher form that the hook guard treats as human-only (`bash -c`,
  `sh -c`, `env`, `xargs`, `find -exec`, `sudo`, `time`, `command`, `exec`, `nohup`, path forms, `node .../aidlc-gate`),
  **Then** the command is classified as the hook classifies it (same kind and `--bolt`), and a line the hook can only
  fail closed on (run-time program name, piped script) exits 2 naming the reason, never `none`.
- `runner-plan#PC-7` (deferred finding 4; f-638f7d3b23d8, CP3 decision 3): **Given** a budget raise (`aidlc-gate
  budget`, `aidlc-gate resume --extra-round`), **When** it is classified at level `supervised` or `assisted` (by
  `decide-allowed` or by the gate with `--decided-by coordinator`), **Then** the decision is `human`, also when
  `--kind procedural` is declared (exit 3 for the declaration, as for any kind that cannot be procedural); at
  `autonomous` the coordinator decides except under the budget exception (unchanged).
- `runner-plan#PC-8` (deferred finding 5; f-6f53c0ef247d): **Given** `decide-allowed` with `--bolt <id>` (or a
  `--command` naming `--bolt`), **When** the bolt's `verification/state.json` cannot be read or validated (looked up in
  the bolt worktree from `run-state.json` or `git worktree list` for branch `bolt/<id>`, then under the root), **Then**
  any `coordinator` decision becomes `human` with rule `always-human.bolt-state-unreadable` and the reason names the file.
- `runner-plan#PC-9` (deferred finding 6): **Given** any escalation event written by this bolt (hook denial of a
  worker), **When** the line is read, **Then** it is `{"v":1,"kind":"escalation","bolt":...,"stage":...,
  "action":...,"reason":...,"ts":...}` in `memory-bank/intents/<intent>/events.jsonl` of the coordinator root (the
  `events.ts` writer, under its lock), with no other fields; `ts` is ISO-8601 UTC with seconds.
- `runner-plan#PC-10` (decision D1, probe G1): **Given** `aidlc-run start --backend orca`, **When** `result.launch`
  is read, **Then** it holds `prepare` (`<binary> terminal create --worktree path:<worktree> --title <bolt-id>
  --command "<worker command>" --json`, one value per element) and `argv` (`<binary> orchestration worker-start
  --terminal {terminal} --worktree path:<worktree> --spec <brief>`), where `{terminal}` is the literal placeholder for
  the handle printed by `prepare`, and the worker command is `env AIDLC_ROLE=worker AIDLC_BOLT=<bolt-id>
  AIDLC_COORDINATOR_ROOT=<root> claude --model <model> [--effort <effort>] --permission-mode dontAsk --settings
  <permissions.json>` with every path single-quoted for the shell and model/effort checked by `checkLaunchValue`.
- `runner-plan#PC-11` (decision D5): **Given** the Orca probe of `aidlc-run start`, **When** the caller is an Orca
  worker (`AIDLC_ROLE` worker value, or `<binary> orchestration check --terminal $ORCA_TERMINAL_HANDLE --peek --json`
  returns a non-empty `dispatchId`), **Then** `orca` is unavailable with the note `orca unavailable: caller is an Orca
  worker` (rows that require Orca refuse with exit 3, `long-bolt` falls back to `subagent`), and the peek is part of
  the single probe of the invocation.
- `runner-plan#PC-12` (decision D6, CP3 decision 6): **Given** the repository `.gitignore`, **When** it is read,
  **Then** `memory-bank/intents/*/run-state.json` and `memory-bank/bolts/*/run/` are ignored; `run-state.json` has
  `schema: aidlc-run-state/v1` and is written atomically under a lock.

- `runner-plan#PC-13` (coordinator msg_0ac14a6257a9, scheduler seam; added in implementing through conflict
  c-2716e1348870, test-wrong): **Given** `memory-bank/execution.yaml`, **When** `loadExecutionConfig(root)` reads it,
  **Then** it returns `backend` (`auto|orca|subagent|session`, default `auto`), `max_parallel_bolts` (integer >= 1,
  default 5), `verifiers_per_bolt` (default 3), `max_parallel_refuters` (default 4), `min_free_memory_mb` (integer
  >= 0, default 1024), `tests.max_parallel_runs` (default 1), `tests.max_workers` (default 2), `orca_required`,
  `accept_coordinator_prompts` (default false); a missing file gives all defaults; an invalid value or an unknown key
  exits 5 naming the file and the key.

## Interpretations

- I-1 `bolt-runner-contract#AC-1`: `autonomy` is no longer a stub. `human-interface-autonomy-44ef99e2` is integrated and
  `bolt.md` ("Expected Outputs") and the coordinator brief require `aidlc-run autonomy get|set` and `decide-allowed`
  wired to `runAutonomyCommand` / `runDecideAllowedCommand`. Stubs that exit 1 with
  `aidlc-run <command>: not implemented (unit <unit>)`: `ask`, `inbox`, `answer` (unit human-interface) and `plan`,
  `next`, `state`, `cleanup` (unit bolt-execution, scheduler bolt). `finish` is implemented here.
- I-2 `backend-selection#AC-1`: the order is the binding correction of the spike CP (decision table rows 1-4, CP3
  decision 14): flag > intent setting > personal override > project setting > table rules > `subagent-fallback`.
  Table rows 6-9 (roles) are not used by `aidlc-run start` (it starts bolts only); they stay documented in the table.
- I-3 `bolt-runner-contract#AC-2` `--spec <brief>`: `--spec` takes text (`worker-start --help`); the value is the
  absolute brief path itself, and the brief starts with the instruction to read and follow it. `launch.argv` is the
  second step of the two-step launch (PC-10); `--model/--effort` cannot be combined with `--terminal`, so they are
  part of the `prepare` command.
- I-4 `worker-permission-profile#AC-2` "any write outside the worktree in `deny`": Claude Code rules cannot express
  "outside a directory" as a deny rule without also denying the worktree (deny wins). Writes outside the allowed paths
  are denied by `defaultMode: dontAsk` (no allow rule matches, `evidence/orca-permissions.md`) and by the hook profile
  check (deny + escalation). `deny` holds `git push`, `gh`, the human-only gate commands in bare and launcher-path form,
  and `Edit`/`Write` of `verification/**`, `.claude/**`, `run-state.json`.
- I-5 `bolt-runner-contract#AC-3` `isolation`: the decision table says Agent `isolation: worktree` is not used
  (`evidence/subagent-worktree.md`): `spawn.isolation` is `null`, `spawn.workdir` is the runner-created worktree and
  the prompt requires the `cd <worktree> && ` prefix (PC-4).
- I-6 `bolt-runner-contract#AC-7` / `backend-selection#AC-6`: `finish` writes the record to the bolt directory of the
  coordinator root (the run-state root), with `stage: construction.worker`; CP3 decision 11 puts integration before
  `finish`, so the bolt's own `model-runs.jsonl` lines are already merged.
- I-7 `orca-binary-resolution#AC-1`: `ORCA_CLI_COMMAND` is one executable (decision table section 2); no argv prefix.
  A value with inner whitespace is returned as is and fails the probe as `not found` (no splitting, G5 open).
- I-8 `worker-permission-profile#AC-3`, subagent: `.claude/agents/aidlc-bolt-worker.md` (new) sets `tools` and
  `permissionMode: dontAsk`; when the coordinator mode is `acceptEdits` or `auto` and
  `accept_coordinator_prompts` is false, `subagent` is unavailable (table section 2); `aidlc-run start` takes the mode
  from `--coordinator-mode <mode>` (unknown when absent: available, note `coordinator mode unknown`).

## Design

Module `integrations/specsmd/src/run/` (exit codes `GATE_EXIT`: 2 usage, 3 refusal, 5 configuration):

- `orca-binary.ts`: `resolveOrcaBinary(env, platform)` (single resolver, docstring with the rule of
  `~/.agents/skills/orchestration/SKILL.md:30-43`), `probeOrca` (`status --json`, worker-caller check of PC-11; one
  probe per invocation, 5 s timeout per step). `src/models/delegate/executor.ts`, `src/models/runs/orca.ts` and
  `src/git/worktree/orca-client.ts` take the binary from the resolver.
- `execution-config.ts`: `memory-bank/execution.yaml` (`schema: aidlc-execution/v1`; `backend`, `max_parallel_bolts`
  5, `verifiers_per_bolt` 3, `max_parallel_refuters` 4, `memory_threshold_mb`, `test_concurrency` 1, `orca_required`
  per bolt id, `accept_coordinator_prompts` false) with `src/schema/execution.schema.json`; this bolt reads
  `backend`, `orca_required`, `accept_coordinator_prompts`; the scheduler bolt reads the limits. Intent setting
  `execution.backend` in `requirements.md`; personal `executor` from `model-selection.local.yaml` (`auto` = unset).
- `select.ts`: `selectBackend(inputs, probe)` pure table rows 1-5 and 10-14 plus availability (section 2); the probe
  is a lazy callback run at most once.
- `brief.ts`, `profile.ts` (`buildPermissionProfile`: allow/deny/defaultMode per bolt type, `stagePaths` + owned
  paths, commands of the verification profile, `aidlc-*` launchers, `git add|commit|status|diff|log`,
  `<binary> orchestration`), `launch.ts` (PC-10; the only launch-argv builder), `subagent.ts` (spawn spec),
  `run-state.ts` (`memory-bank/intents/<intent>/run-state.json`, lock + atomic write), `start.ts`, `finish.ts`
  (`appendRunRecord` of `src/models/runs/log.ts`), `cli.ts` (`createRunCli`), `scheduler/*.stub.ts`,
  `questions/*.stub.ts`; `src/bin/aidlc-run.ts`, `bin/aidlc-run`, `package.json` bin.
- `start` order: validate (bolt exists, status `planned`, not running, `owned_paths` pathspec rule, requires
  integrated via the git model's check) -> resolve `construction.worker` -> select backend (probe) -> unless
  `--dry-run`: write run entry `starting`, run `aidlc-git bolt start <id> --isolated --json` (subagent and orca;
  `session`: without `--isolated`), write brief and profile, mark the entry `running`; any failure rolls back brief,
  profile and run entry and reports the step's exit code.

Hook (`src/hook/`): `worker-profile.ts` (profile lookup: Orca worker by `AIDLC_BOLT` + `AIDLC_COORDINATOR_ROOT`,
subagent worker by `agent_type` + the `cd <worktree>` prefix against `run-state.json` of the hook root; rule matcher
for the generated `Bash(...)`, `Edit(...)`, `Write(...)` forms per simple command; deny + escalation event, PC-3/PC-4),
wired into `pre-tool-use.ts` for Bash and write tools; no `"ask"` anywhere (`worker-permission-profile#AC-6`).

Gate (`src/gate/loop/`): role refusal before dispatch of human-decision commands (PC-1) in `gate-cli.ts` with
`isWorker` semantics shared with the hook; trusted level source (PC-5) in `context.ts` through a new
`src/autonomy/trusted-root.ts` also used by `decide-allowed` and the hook's raise guard.

Autonomy (`src/autonomy/`): PC-6 (`command-kind.ts` reuses the hook's invocation finder), PC-7 (`rules.ts`), PC-8
(`commands.ts`, `budget.ts`), PC-2 (role refusal of `autonomy set` in `commands.ts`).

Delegation (decision record `delegation-decision.md`, D3): `aidlc-models delegate` is removed: `command.ts`,
`delegate.ts`, `orca.ts` of `src/models/delegate/` are deleted, `executor.ts` keeps only `nativeModelPattern` (used by
`src/hook/agent-rules.ts`), `types.ts` keeps only what remains used, `test-helpers.ts` stays (imported by hook tests);
`src/models/cli/main.ts` drops the command; tests of the removed command are removed or moved to `src/run/`.
Catalogue: `construction.worker: { by_complexity: { low: standard, medium: standard, high: deep } }`.
Skill texts: `bolt-start.md` step 7 and the executor note of the tdd bolt type describe the one model, recorded with
`aidlc-sync patch record`.

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default)
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`,
  `integrations/specsmd/**/test-helpers.*`, `integrations/specsmd/test/**`, `integrations/specsmd/vitest.config.*`)
- `stub_files`: `integrations/specsmd/src/run/{types,orca-binary,execution-config,select,brief,profile,launch,subagent,run-state,start,finish,cli}.ts`,
  `integrations/specsmd/src/run/scheduler/commands.stub.ts`, `integrations/specsmd/src/run/questions/commands.stub.ts`,
  `integrations/specsmd/src/bin/aidlc-run.ts`, `integrations/specsmd/bin/aidlc-run`, `integrations/specsmd/package.json`,
  `integrations/specsmd/src/hook/worker-profile.ts`, `integrations/specsmd/src/gate/loop/worker-role.ts`,
  `integrations/specsmd/src/autonomy/trusted-root.ts`, `integrations/specsmd/src/schema/execution.schema.json`
- Non-code outputs of the implement stage: `memory-bank/execution.yaml`, `.specsmd/aidlc/model-catalog.yaml`,
  `.claude/agents/aidlc-bolt-worker.md`, `.gitignore`, `.specsmd/aidlc/skills/construction/bolt-start.md`,
  `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`, `third_party/specsmd/**`
  (patch record), `memory-bank/bolts/bolt-execution-runner-44ef99e2/delegation-decision.md`
- Public interfaces touched: CLI `aidlc-run` (new: `start`, `finish`, `autonomy`, `decide-allowed`, stubs);
  `aidlc-models delegate` removed; `aidlc-gate` human-decision commands (worker refusal, trusted level);
  `aidlc-run decide-allowed` (PC-6..PC-8); hook `pre-tool-use` (worker profile, marker guard); file formats
  `memory-bank/execution.yaml`, `run-state.json`, `run/brief.md`, `run/permissions.json`, `events.jsonl` escalation
  line; catalogue key `construction.worker`; agent definition `aidlc-bolt-worker`; exported `probeOrca`,
  `selectExecutor` (moved), `orcaLaunchArgs` (removed).

### Owned paths extension (requested at CP-A)

`bolt.md` `owned_paths` lack paths that the stories and deferred findings require:

1. `integrations/specsmd/src/run/**` (replaces `src/run/*.ts`, `src/run/backends/**`, the two stub globs)
2. `integrations/specsmd/src/hook/{pre-tool-use,bash-rules,hook-cli,types,path-rules}.ts`,
   `integrations/specsmd/src/hook/worker-*.ts` (not `git-rules.ts`, owned by git-model-migration)
3. `integrations/specsmd/src/gate/loop/{gate-cli,context}.ts`, `integrations/specsmd/src/gate/loop/worker-*.ts`
4. `integrations/specsmd/src/autonomy/**`
5. `integrations/specsmd/src/models/runs/{orca,test-helpers}.ts`, `integrations/specsmd/src/models/cli/main.ts`
6. `integrations/specsmd/src/git/worktree/orca-client.test.ts` (asserts bare `orca` today)
7. `integrations/specsmd/test/models-e2e/delegation.test.ts`, `integrations/specsmd/test/model-selection-wiring.test.ts`
8. `.specsmd/aidlc/model-catalog.yaml`, `.specsmd/aidlc/skills/construction/bolt-start.md`,
   `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`, `third_party/specsmd/**`
9. `.claude/agents/aidlc-bolt-worker.md`, `.gitignore`

Concurrency with git-model-migration (`src/git/**`, `src/hook/git-rules.ts`): no overlap except a shared importer
risk in `src/hook/bash-rules.ts` / `pre-tool-use.ts` if that bolt edits them; the patch stack in `third_party/specsmd`
is shared and is re-recorded at integration if both bolts change it.

## Planned Traceability

Test files (new unless noted): `src/run/cli.test.ts`, `src/run/start.test.ts`, `src/run/finish.test.ts`,
`src/run/select.test.ts`, `src/run/orca-binary.test.ts`, `src/run/profile.test.ts`, `src/run/brief.test.ts`,
`src/run/launch.test.ts`, `src/run/source-scan.test.ts`, `src/hook/worker-profile.test.ts`,
`src/hook/worker-marker.test.ts`, `src/gate/loop/worker-role.test.ts`, `src/autonomy/trusted-root.test.ts`,
`src/autonomy/decide-allowed-runner.test.ts`, `test/run-wiring.test.ts`; fixtures under
`integrations/specsmd/testdata/bolt-execution-runner-44ef99e2/`. Names are final in `vc-02-test-plan.md`.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `bolt-runner-contract#AC-1` | cli.test.ts :: help lists commands, stubs exit 1 with unit message; run-wiring.test.ts :: launcher, bin entry, built entry | I-1 |
| `bolt-runner-contract#AC-2` | start.test.ts :: orca result fields and argv form | fake `aidlc-git`, injected probe |
| `bolt-runner-contract#AC-3` | start.test.ts :: subagent spawn spec, no process started | |
| `bolt-runner-contract#AC-4` | brief.test.ts :: brief content per bolt type | |
| `bolt-runner-contract#AC-5` | start.test.ts :: unknown / not planned / requires missing -> exit 3, nothing created | |
| `bolt-runner-contract#AC-6` | start.test.ts :: dry-run creates nothing | |
| `bolt-runner-contract#AC-7` | finish.test.ts :: one record line, run ended, second finish exit 3 | |
| `bolt-runner-contract#AC-8` | start.test.ts :: model from construction.worker; catalogue key test | |
| `bolt-runner-contract#EC-1..EC-6` | start.test.ts, launch.test.ts, finish.test.ts (one test each) | |
| `backend-selection#AC-1..AC-7` | select.test.ts (table rows, order, rules), start.test.ts (exit codes, notes, probe count) | AC-7 two fixtures |
| `backend-selection#EC-1..EC-5` | select.test.ts, orca-binary.test.ts (timeout), start.test.ts (dry-run probe) | |
| `orca-binary-resolution#AC-1..AC-5`, `#EC-1..EC-5` | orca-binary.test.ts (resolver table, fake `orca` marker file, missing binary, non-zero exit) | EC-5: env form only (WSL not available) |
| `orca-binary-resolution#AC-6` | source-scan.test.ts :: no `"orca"` argv[0] literal in production files | |
| `worker-permission-profile#AC-1..AC-3` | profile.test.ts, launch.test.ts, start.test.ts | |
| `worker-permission-profile#AC-4..AC-7`, `#EC-1..EC-5` | worker-profile.test.ts (deny, escalation line, no ask across rule modules, fake worker per bolt type, lock timeout, coordinator unchanged, role rules) | |
| `stage-delegation-reconcile#AC-1` | manual | decision record file reviewed at CP-A/CP-C |
| `stage-delegation-reconcile#AC-2`, `#AC-3` | source-scan.test.ts (one probe, one selection, one launch builder; no `--worktree current`) | |
| `stage-delegation-reconcile#AC-4` | cli.test.ts of models :: `delegate` not in help; removed test files absent | removal branch of the AC |
| `stage-delegation-reconcile#AC-5` | run-wiring.test.ts :: skill and bolt-type texts name `aidlc-run start`, no `aidlc-models delegate` | plus manual read at CP-C |
| `stage-delegation-reconcile#AC-6` | existing `agent-rules*.test.ts`, `pre-tool-use-agent.test.ts` unchanged and green | |
| `stage-delegation-reconcile#AC-7`, `#EC-2` | select.test.ts :: personal-override row | |
| `stage-delegation-reconcile#EC-1` | finish.test.ts / existing runs tests :: old lines readable | |
| `stage-delegation-reconcile#EC-3` | manual | covered by the decision record (removal, documented replacement) |
| `runner-plan#PC-1` | worker-role.test.ts :: each human-decision command refused under the worker env; each shell form (pipe to sh, xargs, coproc/trap, zsh glob, bash -c, ssh-like wrapper script) | spawned process, no network |
| `runner-plan#PC-2` | cli.test.ts :: autonomy set / answer refused under worker env | |
| `runner-plan#PC-3`, `#PC-4` | worker-marker.test.ts | |
| `runner-plan#PC-5` | trusted-root.test.ts :: worker edit of bolt worktree level ignored; fail closed | git fixture with topic + bolt worktrees |
| `runner-plan#PC-6..PC-8` | decide-allowed-runner.test.ts | |
| `runner-plan#PC-9` | worker-profile.test.ts :: exact event fields | |
| `runner-plan#PC-10` | launch.test.ts | |
| `runner-plan#PC-11` | orca-binary.test.ts :: worker caller makes orca unavailable | |
| `runner-plan#PC-12` | run-wiring.test.ts :: gitignore entries; start.test.ts :: run-state schema | |

## Properties

- `orca-binary-resolution#AC-1..AC-3`: For any environment and platform, `resolveOrcaBinary` SHALL return the trimmed
  `ORCA_CLI_COMMAND` when non-empty, else `orca-dev` when `ORCA_DEV_REPO_ROOT` is non-empty, else on Linux `orca`
  exactly when `ORCA_TERMINAL_HANDLE` is non-empty and `orca-ide` otherwise, else `orca`; it SHALL never return bare
  `orca` on Linux without the marker.
- `backend-selection#AC-1`/`#AC-2`: For any combination of flag, intent, personal, project settings and probe result,
  `selectBackend` SHALL return the backend of the first matching row with its rule id, SHALL never return `session`
  from a table row or the fallback, and SHALL never return `orca` when the caller is an Orca worker.
- `bolt-runner-contract#EC-2`/`#EC-3`: For any brief path and model id, `launch.argv` SHALL hold the path as exactly
  one element, and a model id starting with `-` or holding shell metacharacters SHALL exit 5.
- `runner-plan#PC-1`: For any human-decision command and any non-empty worker value of `AIDLC_ROLE` other than
  `coordinator`, the gate SHALL exit 3 and leave the state files byte-identical.

## Security Surface

- Entry points: `aidlc-run` arguments (bolt id, `--backend`, `--coordinator-mode`, `--outcome`, `--orca-dispatch`,
  `--observed-model`), `memory-bank/execution.yaml`, `requirements.md` frontmatter, `model-selection.local.yaml`,
  `bolt.md` (`owned_paths`, type, stories), hook stdin (`agent_id`, `agent_type`, `tool_input`, `cwd`), hook process
  environment (`AIDLC_ROLE`, `AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT`, `ORCA_*`), output of the Orca probe.
- Trust boundaries: worker (Orca or subagent) -> coordinator files (`run-state.json`, `events.jsonl`,
  `run/permissions.json`); worker-writable bolt worktree -> gate decision authorisation (PC-5); generated shell
  string of `--command` (PC-10) -> the shell of the Orca terminal.
- Sinks: process execution (`aidlc-git`, Orca binary), the `--command` shell string, files written by `start`
  (brief, profile, run state), `model-runs.jsonl`, `events.jsonl`, gate state files (refusal before write).
- Known residual risks to review: env-marker removal by an interpreter (PC-3), worker writes inside its own worktree
  to `requirements.md`/`autonomy.yaml` (PC-5 closes their effect), allow-rule literal matching
  (`evidence/orca-permissions.md`).

## Loop budget

- `max_rounds: 4`, `max_extra_rounds: 1` (override in `bolt.md`, snapshotted by `aidlc-gate init`).
- Justification: 59 story criteria plus 12 plan criteria across five modules (new CLI, hook, gate, autonomy, models),
  risk `public-interface`, and a security-sensitive guard; the previous bolt on the same guard
  (`human-interface-autonomy-44ef99e2`) needed four review rounds. The default `max_rounds: 3` leaves no room for a
  regression round after two fix rounds. `max_extra_rounds` stays at the default 1.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `max_rounds` | 4 | see "Loop budget" |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Binding: CP3 decisions 3, 6, 11, 13, 14; spike CP correction
of the setting-row order (decision table section 3, G10); human decisions of `human-interface-autonomy-44ef99e2`
deferring findings to this bolt (rounds 1-4).

## Changes after CP-A

- 2026-10-20, coordinator seam contract (msg_99e32b39bf82): `bolt-execution-scheduler-44ef99e2` and
  `human-interface-questions-44ef99e2` run in parallel with this bolt. `owned_paths` narrowed to `src/run/*.ts` plus
  `src/run/scheduler/commands.stub.ts` and `src/run/questions/commands.stub.ts`; the stubs export
  `runSchedulerCommand(argv, ctx)` / `runQuestionsCommand(argv, ctx)` returning `{ exitCode, stdout, stderr }` (exit 1,
  `aidlc-run <command>: not implemented (unit <unit>)`), and `cli.ts` imports them by these names.
- 2026-10-20, coordinator decision on the seam (option a): `aidlc-run finish` stays in this bolt. `src/run/finish.ts`
  exports `runFinishCommand(argv, ctx)` (seam signature) and `finishRun(...)`; `cli.ts` routes `finish` to it and
  `plan|next|state|cleanup` to `runSchedulerCommand`. The scheduler bolt adds its finish steps by calling `finishRun`
  and changes the route in `cli.ts` when it integrates.
- 2026-10-20, coordinator alignment with human-interface-questions (msg_b17ad8d1944a, its CP-A D1-D5): Orca worker env
  adds `AIDLC_BACKEND=orca`; the subagent prefix becomes `export AIDLC_ROLE=worker AIDLC_BACKEND=subagent; cd
  <worktree> && ` (PC-4, PC-10, marker guard PC-3 includes `AIDLC_BACKEND`); `execution.yaml` accepts
  `subagent_resume` (boolean, default true; PC-13); `aidlc-run inbox` is refused under the worker role like `answer`
  (PC-2). Applied through a procedural test-wrong extension after the first implementation pass. The questions bolt adds
  three lines at the top of `preToolUse` (merge at integration). Test runs use the shared two-slot wrapper
  `testlock.sh` (coordinator msg_cba1ea896f28).
- 2026-10-20, developer decision FR-17 (coordinator msg_fd642d30a020): the catalogue entry is
  `construction.worker: { tier: standard, effort: medium }` for every complexity (no `by_complexity`), i.e.
  sonnet/medium for claude-code (`bolt-runner-contract#AC-8`). The locked tests pin the earlier `by_complexity` form
  (`test/run-wiring.test.ts`, `src/run/start.test.ts` AC-8); they change in the same procedural extension as the
  alignment above. `bolt-execution-effort-44ef99e2` edits other lines of the catalogue (merge at integration).
