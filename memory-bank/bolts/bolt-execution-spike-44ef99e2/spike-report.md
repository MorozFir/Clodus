---
stage: document
bolt: bolt-execution-spike-44ef99e2
created: 2026-10-19T19:30:00Z
---

## Spike Report: capabilities of the subagent and Orca backends

### Summary

Thirteen capability questions were measured or documented for Claude Code 2.1.303 and Orca 1.4.230
(`spike-exploration.md`, `evidence/`). Both backends can run a verified bolt. The subagent backend is cheaper to start
and supports mid-bolt questions and nested role spawning, but it dies with the coordinator process and depends on the
coordinator's permission mode. The Orca backend survives coordinator restarts and takes a launch-time permission
profile, but it cannot be used by a caller that is itself an Orca worker, and part of its launch and wake path is
unverified. The result is a 14-row ordered decision table:
`memory-bank/intents/parallelisation-44ef99e2/research/backend-decision-table.md` (copy: `decision-table.md` in this
directory).

### Key Findings

1. Nested subagents work (depth 3 by default, 20 concurrent, hooks with own `agent_id`, `updatedInput` applies);
   requirement assumption 2 is refuted. `evidence/subagent-nested.md`.
2. A returned background subagent can be continued with `SendMessage` with its context kept (three returns, and after
   `claude -p --resume`); assumption 1 is confirmed. `evidence/subagent-resume.md`.
3. A subagent bolt dies within about 1 s of SIGINT/SIGHUP of the coordinator; worktree and commits stay, the worktree
   stays `locked`. `evidence/subagent-lifetime.md`.
4. `isolation: worktree` bases on `origin/<default>` with branch `worktree-agent-<id>` under the main checkout; the
   caller controls neither. The runner creates bolt worktrees itself. `evidence/subagent-worktree.md`.
5. The coordinator's mode `acceptEdits`/`auto`/`bypassPermissions` overrides the subagent definition's `dontAsk`;
   `deny` always wins; allow rules match literal commands. `evidence/subagent-permissions.md`.
6. Only `agent_id`/`agent_type` differ between coordinator and subagent hook input; there is no per-subagent
   environment. `evidence/subagent-hook-input.md`.
7. Bare `orca` outside an Orca terminal is the GNOME screen reader; resolution order and probe are fixed.
   `evidence/orca-binary.md`.
8. `worker-start` accepts no settings, permission mode or environment; custom argv needs `terminal create --command`
   followed by `worker-start --terminal` (second step unverified). A worker cannot start workers (depth limit 1).
   `evidence/orca-worker-start.md`.
9. `--permission-mode dontAsk --settings <profile>` gives a worker with no permission prompt; unlisted commands are
   denied silently. `evidence/orca-permissions.md`.
10. A blocking `ask` is answered in the same turn (14 s); an idle worker is not woken by `reply` (coordinator
    observation, not reproduced). `evidence/orca-reply-wake.md`.
11. `check --wait` honours timeout and type filter; returns, replay and visibility rest on coordinator observation.
    `run-create` rebinds the calling terminal. `evidence/orca-check-wait.md`, `evidence/orca-coordinator-handle.md`.
12. `agent_id` does not identify an Orca worker; `AIDLC_ROLE=worker` set by the launch command or a live `check --peek`
    with a `dispatchId` does. `evidence/orca-hook-input.md`.
13. Binding observation of the coordinator (2026-10-19T19:07:16Z): inside an Orca worker (depth 1) `aidlc-models
    delegate` still selects `executor=orca` and the launch is refused (`Sub-worker dispatch is not permitted at depth 2
    (max 1)`), recorded as a failed run in `model-runs.jsonl`.

### Recommendation

**Recommended Approach**: default `backend: auto` in `memory-bank/execution.yaml`. `auto` applies the ordered rules of
the decision table: bounded work and short bolts on `subagent`; long `tdd-verified-construction-bolt` bolts
(`avg_complexity >= 2` or `stories >= 4`), bolts marked `visible-terminal` or `survive-restart`, and non-Claude clients
on `orca`; `session` only through an explicit choice (never selected by a table rule). Explicit choices are applied
first, in the order `--backend` flag > intent setting > personal `executor` override > project setting
(`inception-log.md`, Checkpoint 3 decision 14; story `backend-selection`). The runner creates bolt
worktrees itself, records the agent id, worktree, branch and last stage in `run-state.json` before any spawn, and
records the rule id, the fallback and the client and Orca versions in the run record.

**Rationale**: the subagent backend needs no Orca and keeps questions cheap (resume with context), while the Orca
backend isolates long work from the coordinator process and from the coordinator's permission mode. Roles run as
subagents of whichever executor runs the bolt.

Constraints that force a choice (table section 6, each with its evidence file):

1. A subagent bolt ends with the coordinator process: durable work goes to `orca`. `evidence/subagent-lifetime.md`.
2. A dispatched Orca worker cannot start workers, and `aidlc-models delegate` in a worker still selects `orca`:
   selection never returns `orca` when the caller is an Orca worker. `evidence/orca-worker-start.md`,
   `model-runs.jsonl`.
3. Coordinator permission mode `acceptEdits`/`auto` voids the subagent profile: `subagent` unavailable unless prompts
   are accepted. `evidence/subagent-permissions.md`.
4. No client arguments on `worker-start`: two-step launch with `--permission-mode dontAsk --settings <profile>` and
   `AIDLC_ROLE=worker`. `evidence/orca-worker-start.md`, `evidence/orca-permissions.md`.
5. `isolation: worktree` unusable for a bolt: runner-created worktrees. `evidence/subagent-worktree.md`.
6. Nesting available (depth 3): a subagent bolt spawns its roles; coordinator spawning at stage boundaries when
   `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH < 2`. `evidence/subagent-nested.md`.
7. Binary resolution and probe before `orca` counts as available. `evidence/orca-binary.md`.
8. Idle Orca worker not woken by `reply`: blocking `ask` plus `ask --resume`, fallback `terminal send`.
   `evidence/orca-reply-wake.md`.
9. `run-create` rebinds a terminal: only depth-0 coordinators create or take over Runs. `evidence/orca-check-wait.md`,
   `evidence/orca-coordinator-handle.md`.
10. Worker detection for the human-only guard: `agent_id` for subagents, `AIDLC_ROLE` or `check --peek` for workers.
    `evidence/subagent-hook-input.md`, `evidence/orca-hook-input.md`.
11. Literal allow-rule matching and silent `dontAsk` denial: exact command shapes in profiles and an escalation duty in
    the brief. `evidence/orca-permissions.md`, `evidence/subagent-permissions.md`.
12. Non-Claude clients: `orca` only, refusal without it. `evidence/docs-claude-code.md`,
    `.specsmd/aidlc/model-catalog.yaml:13-24`.

### Implementation Estimate

Components of `bolt-execution-runner-44ef99e2`:

- **Orca binary resolution and probe** (`orca-binary-resolution`): Effort: 0.5-1 day - Confidence: H
- **Availability and rule engine** (inputs, 14 ordered rules, fallbacks, exit 3, rule id in the run record): Effort:
  1-1.5 days - Confidence: H
- **Subagent backend** (worktree creation, `run-state.json` before spawn, `cd <worktree> &&` prompt prefix, mode
  check, role spawn depth check, interrupted-run handling): Effort: 2-3 days - Confidence: M
- **Orca backend** (two-step launch, brief, `AIDLC_ROLE`, caller-is-worker check): Effort: 1.5-2 days - Confidence: L
  (second launch step unverified)
- **Worker permission profile generator** (`worker-permission-profile`): Effort: 1.5-2 days - Confidence: M
- **Stage delegation reconcile** (`aidlc-models delegate` worker-depth guard, bare `orca` removal at
  `integrations/specsmd/src/models/delegate/executor.ts:101,109-114`, `orca.ts:35-48`): Effort: 1-1.5 days -
  Confidence: M

Components of `human-interface-questions-44ef99e2`:

- **Orca question bridge** (blocking `ask`, `ask --resume`, `terminal send` fallback, receipt check): Effort: 1.5-2
  days - Confidence: M (idle wake unreproduced)
- **Subagent `needs-decision` path** (result convention, `SendMessage` continuation, resume after `--resume`): Effort:
  1-1.5 days - Confidence: M
- **Coordinator inbox** (`check --wait` loop with `--ack`, `run-show`/`run-use` at start and resume): Effort: 1.5-2
  days - Confidence: M
- **Human-only guard for workers** (`agent_id`, `AIDLC_ROLE`, `check --peek` dispatch check): Effort: 1 day -
  Confidence: M

### Risks to Monitor

- **Coordinator mode overrides the subagent profile**: Mitigation: runner reads `permission_mode`, refuses or falls
  back as in table section 2.
- **Hook root resolution in a subagent working in another worktree**: Mitigation: `cd <worktree> &&` prefix; test in
  the runner bolt.
- **Unverified `worker-start --terminal`**: Mitigation: verify first from a depth-0 coordinator; fallback launch via
  `--agent claude` with `dontAsk` in the worktree's local settings.
- **Idle Orca worker not woken by `reply`**: Mitigation: blocking `ask` with `--resume`; `terminal send` fallback.
- **Locked leftover worktrees after a coordinator crash**: Mitigation: `git worktree remove --force --force` only for
  worktrees recorded in `run-state.json`.
- **Version drift**: Mitigation: record versions in the run record; re-run probes on upgrade.

### Suggested Next Steps

Spec changes for the human (requirements `requirements.md`, stories):

1. Assumption 2 (subagents cannot spawn nested subagents) is refuted: replace by "nesting works at the default depth
   3; coordinator spawning is the fallback when `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH < 2`". The Technical Constraint
   "nested subagent spawning availability must be verified" is resolved (`evidence/subagent-nested.md`).
2. Assumption 1 is confirmed with limits: the subagent must have finished its turn; a running subagent is lost with
   the coordinator. Assumption 3 is confirmed with limits (type filter measured; returns and replay observed only).
   Assumption 5 is confirmed with conditions (Orca: custom-argv launch only; subagent: coordinator mode `default` or
   `dontAsk`).
3. FR-2 selection order ("per-intent setting, project setting, then `orca` when the probe succeeds, else `subagent`")
   contradicts FR-3 (short bolts on subagents) and ignores the worker depth: replace by the ordered table (flag,
   intent setting, personal override, project setting, client, work kind, bolt properties); `orca` is not available when the caller is itself
   an Orca worker (`evidence/orca-worker-start.md`, `model-runs.jsonl`).
4. FR-2 fallback ("falls back to `subagent` unless `orca` is forced") is refined: rows that require Orca
   (`non-claude-client`, `survive-restart`, `visible-terminal`, forced choices) refuse with exit 3; the fallback to
   `subagent` applies to `long-bolt`; `subagent` itself can be unavailable (coordinator mode `acceptEdits`/`auto`).
5. New runner input: the coordinator's permission mode (hook input `permission_mode`), with the rule that the subagent
   backend is refused in `acceptEdits`/`auto` unless the human accepts prompts (`evidence/subagent-permissions.md`).
   Also new inputs: `orca_required` per bolt and `accept_coordinator_prompts` in `execution.yaml`.
6. FR-2 "`subagent` in its own worktree": the runner creates the worktree and branch; Agent `isolation: worktree` is
   not used (`evidence/subagent-worktree.md`). "`orca` worker in the bolt worktree" needs the two-step launch
   (`terminal create --command` then `worker-start --terminal`); verify the second step from the depth-0 coordinator
   at the start of `bolt-execution-runner-44ef99e2`.
7. FR-3 "work that must survive compaction of the coordinator context": the evidence covers coordinator process exit,
   not compaction. Reword to "survive a coordinator restart" (rule `survive-restart`) or measure compaction. FR-3
   example constraint "a backend that cannot spawn nested subagents" is refuted; the constraints of table section 6
   replace it.
8. Story `backend-decision-rules` lists the rule id `survive-compaction`; the table uses `survive-restart`. Rule ids of
   `backend-selection` and `bolt-runner-contract` are the 14 ids of the table (`flag`, `intent-setting`,
   `personal-override`, `project-setting` and the ten rule rows), plus `subagent-fallback` as the recorded fallback.
9. FR-6: "delivers the answer so the worker resumes (waking an idle Orca worker)" and "resumes without manual
   `terminal send`" hold only for the blocking `ask` path; an idle worker needs `terminal send` (observation of
   2026-10-15). Reword the acceptance criterion or keep `ask --resume` as the only supported path. Re-verify in
   `human-interface-questions-44ef99e2`: reply-wake of an idle worker, the `check --wait` returns and replay, the
   coordinator handle after a terminal replacement (`run-show`, `run-use`), and the 60 s appearance time (not
   measured).
10. FR-7: `dontAsk` denies unlisted commands without any message to the coordinator, so "out-of-profile action becomes
    an escalation" needs a worker-brief duty to send an `escalation` (or hook-side detection); allow rules match
    literal commands (`evidence/orca-permissions.md`). `worker-start --agent claude` cannot carry a profile.
11. FR-9: "refused regardless of `agentId`" is refined: subagents are keyed on `agent_id`, Orca workers on
    `AIDLC_ROLE=worker` (set only by the two-step launch) or a live `check --peek` with a `dispatchId`;
    `ORCA_TERMINAL_HANDLE` marks no worker (`evidence/subagent-hook-input.md`, `evidence/orca-hook-input.md`).
12. `stage-delegation-reconcile`: `aidlc-models delegate` must not select `orca` for an Orca-worker caller; current
    code calls bare `orca`.
13. Open gaps (table section 7): G1 second launch step; G2 idle wake; G3 `check --wait` returns and replay; G4
    coordinator takeover; G5 WSL `ORCA_CLI_COMMAND` form; G6 compaction; G7 default-mode prompt and `/exit` dialog;
    G8 thresholds without duration data; G9 hook root resolution and `baseRef: head`; G10 names of the
    proposed inputs `orca_required` and `accept_coordinator_prompts` (the order of the setting rows is closed); G11 `aidlc-*` role inside an Orca
    worker; G12 spawn depth set through settings; G13 raised Orca nested depth; G14 version drift.

### Artifacts to Archive

- [ ] Prototype code (reusable): `memory-bank/bolts/bolt-execution-spike-44ef99e2/experiments/` (`hooks/dump-hook.sh`,
  `hooks/force-model-hook.js`, `run-headless.sh`, `lifetime.sh`, `summarize-dumps.js`, permission profiles
  `hooks/worker-profile.json`, `hooks/perm-settings.json`, `hooks/probe-agents.json`)
- [ ] Research notes: `memory-bank/bolts/bolt-execution-spike-44ef99e2/evidence/` and
  `memory-bank/bolts/bolt-execution-spike-44ef99e2/experiments/raw/` (hook dumps, receipts)
- [ ] Decision table: `memory-bank/intents/parallelisation-44ef99e2/research/backend-decision-table.md`
