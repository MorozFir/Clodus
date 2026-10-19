# Stage brief: construction.spike.document — bolt bolt-execution-spike-44ef99e2

## Stage: document (spike-bolt, stage 2 of 2)

### Objective
Consolidate the findings of the explore stage into actionable recommendations: the backend decision table and the
spike report.

### Activities (bolt type `.specsmd/aidlc/templates/construction/bolt-types/spike-bolt.md`)
1. Summarize findings. 2. Make recommendations. 3. Estimate implementation. 4. Identify next bolts. 5. Present.

### Expected output
- `memory-bank/intents/parallelisation-44ef99e2/research/backend-decision-table.md` — the decision table (canonical).
- `memory-bank/bolts/bolt-execution-spike-44ef99e2/decision-table.md` — the same table (story path).
- `memory-bank/bolts/bolt-execution-spike-44ef99e2/spike-report.md` — template of the spike-bolt type, with
  "Recommendation" (default preference for `memory-bank/execution.yaml`, `backend: auto`, and every constraint that
  forces a choice with its evidence file) and "Suggested Next Steps" (spec changes for FR-2/FR-3 contradicted by the
  evidence).

### Stories in scope
`memory-bank/intents/parallelisation-44ef99e2/units/bolt-execution/stories/backend-decision-rules.md` (all acceptance
criteria); inputs `subagent-backend-capabilities.md`, `orca-backend-capabilities.md`.

### Read first
- `memory-bank/bolts/bolt-execution-spike-44ef99e2/spike-exploration.md` and `evidence/*.md`
- `memory-bank/intents/parallelisation-44ef99e2/requirements.md` (FR-2, FR-3, FR-6, FR-7, FR-9), `inception-log.md`
  (Checkpoint 3 decisions, binding: 13 stage key `construction.worker`, 14 `personal-override` rule)
- Checkpoint CP-A decision (coordinator, 2026-10-19T19:06:06Z): the table states explicitly (1) nested subagents
  work, so a subagent bolt may spawn its own verification roles; (2) the runner creates bolt worktrees itself, Agent
  `isolation: worktree` is not used; (3) a subagent bolt dies with the coordinator session, resume comes from loop
  state; (4) the two-step Orca launch (`terminal create --command` + `worker-start --terminal`) is unverified and must
  be verified by `bolt-execution-runner-44ef99e2` from the coordinator terminal (depth 0).

### Findings the table must encode (each with its evidence file)
- Backend availability is decided before the rules apply a fallback:
  - `orca` available = binary resolved per `orca-binary.md` (never bare `orca` without `ORCA_TERMINAL_HANDLE`) +
    `<binary> status --json` reachable + the caller is not itself a dispatched Orca worker (a worker cannot start
    workers: `nested_worker_depth_exceeded`, depth limit 1; `orca-worker-start.md`; also observed for
    `aidlc-models delegate` argv at 19:07:16Z).
  - `subagent` available = client `claude-code` + coordinator permission mode not `acceptEdits`/`auto` (those
    override the subagent definition's `permissionMode: dontAsk`, so unlisted commands would prompt in the coordinator
    terminal; `subagent-permissions.md`). The coordinator's mode is in every hook input (`permission_mode`) — a new
    runner input to list as a spec change.
- Roles (`aidlc-test-author`, `aidlc-implementer`, three verifiers, `aidlc-finding-refuter`, `researcher`, review)
  always run as subagents of the bolt executor: session bolt -> coordinator spawns; subagent bolt -> the bolt subagent
  spawns (nested depth 2 of 3, hooks and model forcing apply, `subagent-nested.md`), fallback coordinator at stage
  boundaries when `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH < 2`; orca bolt -> the worker session spawns them (never Orca
  sub-workers).
- Questions: orca -> `ask` kept blocking, `ask --resume` on timeout, coordinator fallback `terminal send` for an idle
  worker (`orca-reply-wake.md`); subagent -> bolt subagent ends its turn with a `needs-decision` result, the
  coordinator asks the human and continues the same agent id with `SendMessage` (`subagent-resume.md`); agent id and
  worktree recorded in `run-state.json` before the spawn.
- Lifetime: a subagent bolt dies with the coordinator process (`subagent-lifetime.md`) -> work that must survive a
  coordinator restart goes to `orca`; the runner creates bolt worktrees itself (`isolation: worktree` bases on
  `origin/<default>` with branch `worktree-agent-<id>`, `subagent-worktree.md`).
- Orca launch for a bolt: `terminal create --worktree path:<wt> --command "env AIDLC_ROLE=worker claude --model <m>
  --effort <e> --permission-mode dontAsk --settings <profile>"` + `worker-start --terminal <h> --worktree path:<wt>
  --spec <brief>` (second step unverified; `orca-worker-start.md`, `orca-permissions.md`).
- Existing ids to keep: `personal-override` (inception-log CP3 decision 14: personal `executor` in
  `memory-bank/model-selection.local.yaml`), stage key `construction.worker` (decision 13).
- Suggested thresholds (adjust only with a reason): long bolt = `type: tdd-verified-construction-bolt` and
  (`complexity.avg_complexity >= 2` or `len(stories) >= 4`); short bolt = any other bolt.

### Constraints
- Rules: ordered, kebab-case ids, conditions decidable from runner data (`bolt.md` `type`, `complexity`, `stories`,
  `requires_bolts`; work kind bolt|role; client from `aidlc-models resolve`; Orca probe; `memory-bank/execution.yaml`),
  last row catch-all, fallback per row (Orca unreachable -> `subagent` unless the rule requires Orca, then exit 3),
  `session` never selected by a rule. A rule without evidence is not written; the gap goes to the report.
- Write only the files listed above. No checkpoint, no bolt status change, no commit.
