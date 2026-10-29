# Backend decision table

The canonical copy is `memory-bank/intents/parallelisation-44ef99e2/research/backend-decision-table.md`.

Intent `parallelisation-44ef99e2`, unit `bolt-execution`, story `backend-decision-rules`, bolt
`bolt-execution-spike-44ef99e2`. Versions under test: Claude Code 2.1.303, Orca 1.4.230. Evidence paths are relative to
`memory-bank/bolts/bolt-execution-spike-44ef99e2/`. Evidence ids such as C5.4 refer to `evidence/docs-claude-code.md`.

Terms: a backend is `subagent` (Claude Code background subagent inside the coordinator process), `orca` (Orca worker:
own client process in an own terminal) or `session` (the coordinator runs the bolt itself). Work kind is `bolt` or
`role`. Roles: `aidlc-test-author`, `aidlc-implementer`, `aidlc-security-verifier`, `aidlc-functional-verifier`,
`aidlc-edge-case-auditor`, `aidlc-finding-refuter`, `researcher`, review.

## 1. Inputs

| Input | Values | Data source |
|-------|--------|-------------|
| `work_kind` | `bolt`, `role` | The runner call (bolt launch or role spawn) |
| `role` | role name, only for `work_kind=role` | The runner call |
| `bolt.type` | e.g. `tdd-verified-construction-bolt`, `simple-construction-bolt`, `spike-bolt` | `bolt.md` front matter `type` |
| `bolt.avg_complexity` | number | `bolt.md` front matter `complexity.avg_complexity` |
| `bolt.stories_count` | integer | `len(stories)` of `bolt.md` |
| `bolt.requires_bolts` | list | `bolt.md`; used by the scheduler (DAG order), not by any rule below |
| `client` | `claude-code`, `codex`, ... | `aidlc-models resolve` for the work's stage key (bolt: `construction.worker`; role: the role's stage key) |
| `personal_executor` | `subagent`, `orca`, unset | `memory-bank/model-selection.local.yaml` `executor` for the stage key (CP3 decision 14) |
| `flag_backend` | `subagent`, `orca`, `session`, unset | `--backend` of `aidlc-run start` |
| `intent_backend` | `auto`, `subagent`, `orca`, `session`, unset | `execution.backend` in the front matter of `memory-bank/intents/<intent>/requirements.md` (story `backend-selection`) |
| `project_backend` | `auto`, `subagent`, `orca`, `session`, unset | `backend` in `memory-bank/execution.yaml`; a missing file counts as `auto` |
| `orca_required` | subset of `visible-terminal`, `survive-restart` | `memory-bank/execution.yaml`, per bolt id (new field, name to be fixed by the runner) |
| `accept_coordinator_prompts` | boolean, default false | `memory-bank/execution.yaml` (new field, name to be fixed by the runner) |
| `orca_available` | boolean | Section 2 |
| `subagent_available` | boolean | Section 2 |
| `caller_is_orca_worker` | boolean | `AIDLC_ROLE=worker` in the caller's environment, or `<binary> orchestration check --terminal $ORCA_TERMINAL_HANDLE --peek --json` naming a `dispatchId` (`evidence/orca-hook-input.md`). `ORCA_TERMINAL_HANDLE` alone is not a marker |
| `coordinator_permission_mode` | `default`, `dontAsk`, `plan`, `acceptEdits`, `auto`, `bypassPermissions` | `permission_mode` of the hook input of the coordinator's own tool call (`evidence/subagent-hook-input.md`), recorded by the runner |
| `max_spawn_depth` | integer, default 3 | `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` in the coordinator process environment; unset means 3 (`evidence/subagent-nested.md`, C3.1-C3.5) |

## 2. Backend availability

Availability is decided before the rules apply a fallback.

`orca_available` is true only when all of the following hold:

1. The Orca binary resolves per `evidence/orca-binary.md`: `ORCA_CLI_COMMAND` (single executable path; refuse when it
   contains whitespace until a WSL sample exists), then `ORCA_DEV_REPO_ROOT` -> `orca-dev`, then `orca` when
   `ORCA_TERMINAL_HANDLE` is set, otherwise `orca-ide` from `PATH`, then `~/.local/bin/orca-ide`. Bare `orca` without
   `ORCA_TERMINAL_HANDLE` is never used (resolves to the GNOME screen reader, `evidence/orca-binary.md`). A failure of
   the selected binary is reported and does not switch binaries.
2. `<binary> status --json` is reachable (`evidence/orca-binary.md`, "Consequence").
3. `caller_is_orca_worker` is false. A dispatched worker cannot start a worker: `nested_worker_depth_exceeded`
   (`Sub-worker dispatch is not permitted at depth 2 (max 1)`, `evidence/orca-worker-start.md`). Binding observation of
   the coordinator: `aidlc-models delegate` run inside an Orca worker (depth 1) still selected `executor=orca` and was
   refused by the depth limit (run of 2026-10-19T19:07:16Z, recorded as a failed run, record `ts` 19:07:25Z, in
   `model-runs.jsonl`). Backend selection never chooses `orca` for a caller that is an Orca worker, whatever the rule.
   The limit is a desktop setting (Settings -> Orchestration -> "Nested worker depth"); the table assumes the default
   (1) and a `nested_worker_depth_exceeded` result of a launch also marks `orca` unavailable for that call.

`subagent_available` is true only when all of the following hold:

1. `client` is `claude-code` (subagents are a Claude Code feature; `evidence/docs-claude-code.md`; catalogue
   `.specsmd/aidlc/model-catalog.yaml:13-24`: `claude-code: [subagent, orca]`, `codex: [orca]`).
2. `coordinator_permission_mode` is not `acceptEdits` and not `auto`, or `accept_coordinator_prompts` is true. In those
   modes the parent mode overrides the subagent definition's `permissionMode: dontAsk` (C5.4), so an unlisted command of
   a background subagent prompts in the coordinator terminal and the subagent waits (C1.1, C5.8;
   `evidence/subagent-permissions.md`). `bypassPermissions` never prompts but applies no profile (only deny rules and
   hooks restrict it); it counts as available and the run record states `profile_enforced=false`.
3. For a bolt whose roles the bolt subagent spawns itself (section 4): `max_spawn_depth >= 2`. Otherwise the subagent
   stays available and the coordinator spawns the roles (section 4).

`session` is always available and is never selected by a rule except the setting rows `flag`, `intent-setting` and
`project-setting` (section 3).

## 3. Rules

Rows are applied in order; the first matching row selects the backend. The last row matches every input. `refuse`
means: no execution, exit code 3, the message names the rule id and the unavailable backend. A fallback is taken only
when stated and is recorded in the run record with the rule id and the reason.

| Order | Rule id | Condition | Backend | Fallback when the backend is unavailable | Reason | Evidence |
|-------|---------|-----------|---------|------------------------------------------|--------|----------|
| 1 | `flag` | `flag_backend` is set | the value of `flag_backend` | `session`: none needed; `orca` or `subagent`: refuse | Explicit choice of the caller; first in the order of story `backend-selection` | `evidence/orca-binary.md`, `evidence/subagent-permissions.md` |
| 2 | `intent-setting` | `intent_backend` is `subagent`, `orca` or `session` | the value of `intent_backend` | `session`: none needed; `orca` or `subagent`: refuse | Per-intent choice; an intent value `auto` skips rows 2 and 4 (story `backend-selection` edge case "Intent `auto` wins") | `evidence/orca-binary.md`, `evidence/subagent-permissions.md` |
| 3 | `personal-override` | rows 1-2 did not match and `personal_executor` is set (`subagent` or `orca`) | the value of `personal_executor` | refuse | Personal backend override, ordered after the flag and the intent setting and before the project setting (`inception-log.md`, Checkpoint 3 decision 14; coordinator decision of 2026-10-19T19:13:42Z); forced choices never fall back (FR-2) | `evidence/orca-binary.md`, `evidence/subagent-permissions.md` |
| 4 | `project-setting` | `intent_backend` is unset and `project_backend` is `subagent`, `orca` or `session` | the value of `project_backend` | `session`: none needed; `orca` or `subagent`: refuse | Project default after the personal override | `evidence/orca-binary.md`, `evidence/subagent-permissions.md` |
| 5 | `non-claude-client` | `client` is not `claude-code` | `orca` | refuse (no fallback to `subagent`) | Subagents exist only in Claude Code; catalogue lists `codex: [orca]` | `evidence/docs-claude-code.md`, `evidence/orca-worker-start.md` |
| 6 | `verification-role` | `work_kind=role` and `role` in (`aidlc-test-author`, `aidlc-implementer`, `aidlc-security-verifier`, `aidlc-functional-verifier`, `aidlc-edge-case-auditor`) | `subagent` | `orca` when `orca_available`, else refuse | Bounded non-interactive work returning to its spawner; nested spawn, hooks with own `agent_id` and model forcing work in a subagent and inside an Orca worker | `evidence/subagent-nested.md`, `evidence/subagent-hook-input.md`, `evidence/orca-hook-input.md` |
| 7 | `refuter` | `work_kind=role` and `role=aidlc-finding-refuter` | `subagent` | `orca` when `orca_available`, else refuse | One run per finding and lens, result returns to the spawner; nested `aidlc-finding-refuter` spawn measured at depth 2 | `evidence/subagent-nested.md` |
| 8 | `research` | `work_kind=role` and `role=researcher` | `subagent` | `orca` when `orca_available`, else refuse | Bounded work whose result returns to the coordinator; a finished subagent can be continued with its context | `evidence/subagent-resume.md`, `evidence/subagent-nested.md` |
| 9 | `review` | `work_kind=role` and `role` is a review role not named above | `subagent` | `orca` when `orca_available`, else refuse | Same as `research` | `evidence/subagent-resume.md`, `evidence/subagent-nested.md` |
| 10 | `survive-restart` | `work_kind=bolt` and `survive-restart` in `orca_required` | `orca` | refuse | A subagent bolt is killed within about 1 s of the coordinator process ending; an Orca worker is a separate process and its Run mailbox survives a coordinator restart | `evidence/subagent-lifetime.md`, `evidence/orca-coordinator-handle.md`, `evidence/orca-hook-input.md` |
| 11 | `visible-terminal` | `work_kind=bolt` and `visible-terminal` in `orca_required` | `orca` | refuse | Only an Orca worker has an own terminal, which `terminal create` makes visible | `evidence/orca-worker-start.md`, `evidence/orca-permissions.md` |
| 12 | `long-bolt` | `work_kind=bolt` and `bolt.type=tdd-verified-construction-bolt` and (`bolt.avg_complexity >= 2` or `bolt.stories_count >= 4`) | `orca` | `subagent` when `subagent_available`, else refuse | Longest exposure to a coordinator restart, to the coordinator's permission mode and to result context; Orca worker has an own process, a launch-time permission profile and no per-result context cost | `evidence/subagent-lifetime.md`, `evidence/subagent-permissions.md`, `evidence/orca-permissions.md` |
| 13 | `short-bolt` | `work_kind=bolt` (every bolt not matched above) | `subagent` | `orca` when `orca_available`, else refuse (message names `backend: session` as the explicit alternative) | Bounded bolt returning to the coordinator; resume gives mid-bolt questions; no Orca needed | `evidence/subagent-resume.md`, `evidence/subagent-nested.md`, `evidence/subagent-worktree.md` |
| 14 | `default-subagent` | any input (catch-all: unlisted role name, any other work) | `subagent` | `orca` when `orca_available`, else refuse | Safe default for bounded work returning to the spawner | `evidence/subagent-nested.md` |

Notes on the table:

- Rows 1-4 resolve the backend by explicit choice (flag > intent setting > personal override > project setting), row 5
  by client, rows 6-9 by work kind, rows 10-14 by bolt properties. Exactly one row matches because the first match wins
  and row 14 matches every input. A setting value `auto` matches no setting row.
- `auto` is the default recommended for `memory-bank/execution.yaml`. When a fallback to `subagent` is taken, the run
  record names the matched rule and `subagent-fallback` (story `backend-selection`, `result.rule`).
- A row that requires Orca (5, 10, 11, and 1-4 with value `orca`) never falls back to `subagent`. When
  `caller_is_orca_worker` is true, these rows refuse (exit 3); row 12 falls back to `subagent`.
- The thresholds of row 12 (`avg_complexity >= 2`, `stories_count >= 4`) are the suggested values of the plan; no
  duration measurement exists (gap G8).
- `session` selected by a setting row is sequential: the coordinator runs the bolt itself and spawns roles as
  subagents (section 4).

## 4. Role spawning per backend

Roles run as subagents of the bolt executor. An Orca worker runs a role only through rows 1-4 or the fallback of
rows 6-9, and never from inside an Orca worker: `caller_is_orca_worker` makes `orca` unavailable there
(`evidence/orca-worker-start.md`).

| Bolt backend | Who spawns the roles | Hand-off points | Evidence |
|--------------|----------------------|-----------------|----------|
| `session` | The coordinator, as subagents of its own session (today's behaviour: roles spawn as subagents unless `executor: orca` is set locally) | none: one executor for the whole bolt | `evidence/subagent-hook-input.md` (`agent_id` present only inside a subagent) |
| `subagent`, `max_spawn_depth >= 2` | The bolt subagent itself: coordinator -> bolt subagent -> role is depth 2 of 3. Hooks fire for the role with its own `agent_id`; the `updatedInput` model forcing applies to nested Agent calls. At most 20 concurrent subagents per session, so the three parallel verifiers need at most 4 of 20 per bolt | none inside the bolt; the bolt subagent returns at the end or with `needs-decision` (section 5) | `evidence/subagent-nested.md` (E1, E3; C3.1-C3.6) |
| `subagent`, `max_spawn_depth < 2` (fallback) | The coordinator spawns each role; the bolt subagent does not spawn | Stage boundaries of the bolt: test-authoring -> implementing -> verify (three verifiers) -> triage (refuters) -> extending-tests; the bolt subagent ends its turn at each boundary with a result naming the next role | `evidence/subagent-nested.md` (C3.1: `1` disables nesting) |
| `subagent`, nested spawn without hooks (partial confirmation) | Treated as unavailable for verification roles: use the fallback row above | as above | `evidence/subagent-nested.md` (hooks measured: present) |
| `orca` | The worker session (a top-level Claude Code session, no `agent_id`) spawns the roles as its own subagents; its subagents carry `agent_id`, and `AIDLC_ROLE=worker` is visible to all hooks including theirs | none inside the bolt | `evidence/orca-hook-input.md`, `evidence/orca-worker-start.md` |

The worker's own spawn path for `aidlc-*` roles inside an Orca worker was measured with `general-purpose`; the role
definitions were measured at depth 2 in a subagent (`evidence/subagent-nested.md`). See gap G11.

## 5. Question routing per backend (interactive bolts)

| Backend | How a question leaves the bolt | How the answer returns | Evidence |
|---------|--------------------------------|------------------------|----------|
| `orca` | Worker runs `orchestration ask` as a blocking call with a long timeout, from its Dispatch; the question goes to the Run mailbox. The worker never ends its turn on a pending question: on timeout it runs `ask --resume <message_id>` | Coordinator `reply`; the blocking `ask` returns in the same turn (measured 14 s round trip). If the worker is observed idle with a replied question, the coordinator sends the answer with `terminal send --terminal <worker> --text <answer> --enter --wait-submit 30` and checks receipt stage `turn_started` (an idle worker is not woken by `reply`, coordinator observation of 2026-10-15) | `evidence/orca-reply-wake.md` |
| `orca`, coordinator restarted | Question stays in the Run mailbox | New coordinator compares `run-show --id <run> --json` `coordinator_handle` with `$ORCA_TERMINAL_HANDLE`, runs `run-use --id <run>` when they differ, drains with a consuming `check`, acknowledges each batch with `--ack`; `check --wait --types question,escalation,worker_done` as the blocking wait | `evidence/orca-coordinator-handle.md`, `evidence/orca-check-wait.md` |
| `subagent` | The bolt subagent ends its turn with a `needs-decision` result; the coordinator receives the completion notification, which starts a turn even while idle | Coordinator asks the human, then continues the same agent id with `SendMessage` carrying the answer; context is kept over three returns and after `claude -p --resume`; model and effort stay in effect. Agent id, worktree and last stage are recorded in `run-state.json` before the spawn. A subagent that was still running when the coordinator died is not resumed: restart the bolt from its last committed stage | `evidence/subagent-resume.md`, `evidence/subagent-lifetime.md` |
| `session` | The coordinator asks the human directly | direct | not an experiment subject |

Roles never ask the human; a verification role reports to its spawner (the bolt executor).

## 6. Constraints that force a choice

| # | Constraint | Forces | Evidence |
|---|------------|--------|----------|
| K1 | A subagent bolt lives exactly as long as the coordinator process (SIGINT/SIGHUP end it within about 1 s; worktree and commits stay, worktree `locked`) | Work that must survive a coordinator restart goes to `orca` (row `survive-restart`); the runner records each run in `run-state.json` before the spawn and offers restart from the last committed stage | `evidence/subagent-lifetime.md` |
| K2 | A dispatched Orca worker cannot start workers (`nested_worker_depth_exceeded`, depth 1) and `aidlc-models delegate` in a worker still selects `orca` and is refused | `orca` is unavailable when the caller is an Orca worker; roles in a worker run as its subagents | `evidence/orca-worker-start.md`, `model-runs.jsonl` (run of 19:07:16Z, failed) |
| K3 | The coordinator's permission mode `acceptEdits`/`auto` overrides the subagent definition's `permissionMode: dontAsk` | `subagent` unavailable in those modes unless the human accepts prompts in the coordinator terminal; `default`/`dontAsk` plus `dontAsk` definition plus allow/deny lists gives no prompt | `evidence/subagent-permissions.md` (C5.4, C5.8) |
| K4 | `worker-start` has no flag for settings, permission mode or environment | An Orca bolt worker is launched in two steps: `terminal create --worktree path:<wt> --command "env AIDLC_ROLE=worker claude --model <m> --effort <e> --permission-mode dontAsk --settings <profile>"`, then `worker-start --terminal <h> --worktree path:<wt> --spec <brief>` (second step unverified, G1) | `evidence/orca-worker-start.md`, `evidence/orca-permissions.md` |
| K5 | `isolation: worktree` bases on `origin/<default>`, names the branch `worktree-agent-<id>`, path under the main checkout | The runner creates bolt worktrees itself (`git worktree add -b bolt/<bolt-id> <path> <topic HEAD>`) and spawns the subagent without `isolation`; every Bash call of the subagent starts with `cd <worktree> &&` | `evidence/subagent-worktree.md` |
| K6 | Nested subagent spawn works (default depth 3, 20 concurrent); `1` disables it | Subagent bolt spawns its own roles; fallback to coordinator spawning at stage boundaries when depth < 2 | `evidence/subagent-nested.md` |
| K7 | Bare `orca` outside an Orca terminal is the GNOME screen reader; `ORCA_CLI_COMMAND`/`orca-ide`/`orca-dev` resolution order | Binary resolution is part of `orca_available`; no fall-through to another binary | `evidence/orca-binary.md` |
| K8 | An idle Orca worker is not woken by `reply` | Worker keeps `ask` blocking and uses `ask --resume`; coordinator falls back to `terminal send --wait-submit 30` | `evidence/orca-reply-wake.md` |
| K9 | `run-create` in a terminal rebinds that terminal as the coordinator of the new Run | Only depth-0 coordinators run `run-create`/`run-use`; workers never do | `evidence/orca-check-wait.md`, `evidence/orca-coordinator-handle.md` |
| K10 | `agent_id` is the only discriminator of a subagent; no per-subagent environment; `AIDLC_ROLE=worker` marks an Orca worker only when set by the runner's launch command; `ORCA_TERMINAL_HANDLE` marks no worker | Human-only guard (FR-9) keys subagents on `agent_id` and workers on `AIDLC_ROLE` or a live `check --peek` with a `dispatchId` | `evidence/subagent-hook-input.md`, `evidence/orca-hook-input.md` |
| K11 | Allow rules match the literal command; `dontAsk` denies the rest without a prompt, and `deny` always wins | Worker/bolt profiles list the exact command shapes of the stage; a denial is visible only in the worker transcript, so the brief requires an `escalation` for an unresolvable denial | `evidence/orca-permissions.md`, `evidence/subagent-permissions.md` |
| K12 | Only Claude Code has subagents | `non-claude-client` -> `orca`, refusal without Orca | `evidence/docs-claude-code.md`, `.specsmd/aidlc/model-catalog.yaml:13-24` |

## 7. Gaps without evidence (not turned into rules)

| # | Gap | Where it is resolved |
|---|-----|----------------------|
| G1 | `worker-start --terminal` on a terminal made by `terminal create --command` is unverified (refused only by the depth limit). Fallback if refused: `worker-start --agent claude` with `.claude/settings.local.json` of the worktree set to `dontAsk` by the runner | `bolt-execution-runner-44ef99e2`, from a depth-0 coordinator (`evidence/orca-worker-start.md`) |
| G2 | Idle Orca worker not woken by `reply`: observed 2026-10-15, not reproduced. The blocking-`ask` path was measured once (this bolt worker to its coordinator, 14 s); `ask` from a terminal without a Dispatch is refused (`dispatch_inactive`) | `human-interface-questions-44ef99e2` (`evidence/orca-reply-wake.md`) |
| G3 | `check --wait` return on ask/escalation/worker_done, replay until `--ack`, visibility without `--all`: coordinator observation only; a wait without `--timeout-ms` (default deadline) not measured; keepalive lines seen once in the stdout capture, once on stderr | `human-interface-questions-44ef99e2` (`evidence/orca-check-wait.md`) |
| G4 | Coordinator terminal replaced: delivery target and `run-use` takeover not reproduced with a live Dispatch | `human-interface-questions-44ef99e2` (`evidence/orca-coordinator-handle.md`) |
| G5 | `ORCA_CLI_COMMAND` form (path or command line) and `ORCA_DEV_REPO_ROOT` behaviour: not observable (no WSL, no dev checkout) | `orca-binary-resolution` (`evidence/orca-binary.md`) |
| G6 | Survival of either backend across compaction of the coordinator context: not tested (only process exit measured for `subagent`) | runner or docs bolt; row `survive-restart` states restart, not compaction |
| G7 | Interactive coordinator in `default` mode with a background subagent hitting an unlisted command (prompt surfacing) and `/exit` with background work: documented (C1.1, C5.8, C7.1-C7.4), not run | `evidence/subagent-permissions.md`, `evidence/subagent-lifetime.md` |
| G8 | Thresholds of `long-bolt` (`avg_complexity >= 2`, `stories_count >= 4`) are not derived from measured bolt durations | FR-1 baseline (unit `process-metrics`) |
| G9 | Hook root resolution in a subagent working in another worktree (`CLAUDE_PROJECT_DIR`, `cwd` name the coordinator's worktree); `worktree.baseRef: head` semantics | `bolt-execution-runner-44ef99e2` (`evidence/subagent-worktree.md`) |
| G10 | Source and name of the proposed `orca_required` and `accept_coordinator_prompts` inputs (proposals for the runner). Closed: the order flag > intent setting > `personal-override` > project setting > table rules follows `inception-log.md`, Checkpoint 3 decision 14, and story `backend-selection` (coordinator decision 2026-10-19T19:13:42Z) | `backend-selection` in `bolt-execution-runner-44ef99e2` |
| G11 | `aidlc-*` role spawned inside an Orca worker (measured with `general-purpose`); resume of a bolt subagent with live nested children | `bolt-execution-runner-44ef99e2` |
| G12 | Effective `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` when set through settings `env` instead of the process environment | `bolt-execution-runner-44ef99e2` |
| G13 | Nested worker depth raised in the Orca desktop setting: behaviour of this table not tested | `evidence/orca-worker-start.md` |
| G14 | Version drift (CHANGELOG 2.1.302 vs docs on fork mode and foreground nested spawns) | runner records `claude --version` and `orca --version` in the run record |
