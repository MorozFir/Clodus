---
id: coordinator-loop-skill
unit: methodology-docs
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: methodology-docs-skills-44ef99e2
implemented: true
---

# Story: coordinator-loop-skill

## User Story

**As a** developer who starts construction of an intent in my terminal
**I want** the construction agent, the `bolt-start` skill and the tdd-verified bolt type to drive the coordinator loop
of `aidlc-run`, its backends, question routing and autonomy rules
**So that** parallel bolts run from the skills alone, without knowledge kept in personal memory files

## Acceptance Criteria

- [ ] **Given** an intent with planned bolts, **When** the construction agent is activated with `--intent <intent-id>`
  and no `--bolt-id`, **Then** "On Activation" and "Construction Workflow" of `.specsmd/aidlc/agents/construction-agent.md`
  describe the loop in this order: `aidlc-run plan --intent`, `aidlc-run next --intent`, `aidlc-run start <bolt-id>` for
  every ready bolt up to `max_parallel_bolts` (default 5, `memory-bank/execution.yaml`), wait for events without busy
  polling, `aidlc-run finish <bolt-id>`, repeat from `next`, `aidlc-run cleanup`; the rule "Never auto-select a bolt"
  (`construction-agent.md:24`, `bolt-list.md:144`) is replaced by "`aidlc-run next` selects the bolts", and single-bolt
  mode with `--bolt-id` is kept
- [ ] **Given** `bolt-start.md`, **When** a reviewer reads the start of a bolt, **Then** it names the three backends
  `orca`, `subagent`, `session`, states that the backend and the rule that selected it come from the output of
  `aidlc-run start` (never chosen by hand), that for `subagent` the coordinator performs the spawn from the printed spawn
  spec and for `orca` runs the printed argv as given, and links the decision table of `docs/en/execution/guide.md`
- [ ] **Given** a question, checkpoint or escalation raised by a running bolt, **When** the skill describes its handling,
  **Then** it is shown with `aidlc-run inbox --intent <intent-id>` and answered with `aidlc-run answer <id>`; the skill
  states that workers never open a local prompt, and no step instructs `orca terminal send`, `orca terminal read`,
  `orchestration check --all` or a hand-written watcher script to reach a worker
- [ ] **Given** a checkpoint, disposition, procedural approval, push/MR, spec-wrong, abort or scope decision, **When** the
  coordinator is about to decide, **Then** the skill requires `aidlc-run decide-allowed --kind <kind> --intent <intent-id>`
  first, asks the developer on `ask-human`, decides by recommendation on `allow` with a record that carries
  `decided-by: coordinator`, the level and the rule, and states that push and MR/PR stay human at every level
- [ ] **Given** step 7 of `bolt-start.md` (`:172-233`), **When** it is compared with the reconciled contract of
  `bolt-execution/stage-delegation-reconcile`, **Then** it describes one delegation model only, and every `aidlc-run` and
  `aidlc-models` command and option written in the changed skills exists in the `--help` output of that CLI
- [ ] **Given** `tdd-verified-construction-bolt.md` (executor rules `:170-195`, verifier spawn `:390-410`, human-only
  commands `:469-470`), **When** a reviewer reads it, **Then** it states how the verification roles run under the `orca`
  and the `subagent` backend (per the spike result of `bolt-execution/subagent-backend-capabilities`), and that human-only
  `aidlc-gate` commands and `--approved-by` are refused in Orca workers and subagents (`AIDLC_ROLE=worker` or `agentId`),
  not only in subagents
- [ ] **Given** a finished bolt, **When** step 10 of `bolt-start.md` is read, **Then** it states that the coordinator
  integrates an isolated bolt through `aidlc-run finish <bolt-id>` in dependency order with one merge commit carrying
  `Bolt: <bolt-id>`, that a session bolt on the topic branch (`bolt_branches: when-isolated`) needs no integration, and
  that the text matches the behavior of `.specsmd/aidlc/scripts/bolt-complete.cjs` after `git-model/single-merge-integration`
- [ ] **Given** a coordinator restart in the middle of a DAG, **When** the skill is followed, **Then** it runs
  `aidlc-run state --intent <intent-id>` and `aidlc-run inbox --intent <intent-id>` before any `start`, shows pending
  questions again and continues the loop from the recorded state
- [ ] **Given** `.specsmd/aidlc/scripts/bolt-complete.cjs`, **When** a bolt completes, **Then** the script commits in the bolt worktree but no longer runs `aidlc-git integrate`; integration is done by the coordinator through `aidlc-run finish <bolt>` (CP3 decision 11)
- [ ] **Given** a bolt run on the `subagent` backend, **When** the construction skill and the tdd-verified bolt type describe its verification roles, **Then** the coordinator spawns the roles (test author, implementer, verifiers, refuters) at stage boundaries in the bolt worktree, the subagent bolt worker does not spawn nested subagents, and bolts that need the full worker profile run on `orca` (human decision 2026-10-21, residual findings f-1ad29eecb509 / f-394796da9092 of bolt-execution-runner-44ef99e2)
- [ ] **Given** a bolt started by the coordinator (`aidlc-git bolt start --isolated` before the worker launch), **When** the worker begins, **Then** the skill still sets `status: in-progress` and `started` in bolt.md (bolt-complete refused 'status planned' twice)

## Technical Notes

- `.specsmd/aidlc/agents/construction-agent.md:16-24` (activation, never auto-select), `:38-50` (workflow diagram),
  `:72-78` (bolt types list names only `ddd-construction-bolt`; add `simple-construction-bolt`, `spike-bolt`,
  `tdd-verified-construction-bolt`).
- `.specsmd/aidlc/skills/construction/bolt-start.md:107-117` (bolt start, worktree), `:135-150` (freeze), `:172-233`
  (executor choice through `aidlc-models delegate`), `:235-247` (checkpoints in the main session), `:302-307` (stage
  commit), `:315-357` (completion, commit + integrate).
- `.specsmd/aidlc/skills/construction/bolt-list.md:144`.
- `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md:170-195`, `:390-410`, `:469-470`.
- `.claude/agents/specsmd-construction-agent.md` and `.claude/commands/specsmd-construction-agent.md`: `--unit` is
  required today; add `--intent` for the loop.
- Command names, options and exit codes are taken from the implemented CLIs, not from this story; where they differ,
  the CLI wins and the story is noted in the bolt artifacts.

## Dependencies

### Requires
- bolt-execution/bolt-runner-contract, backend-selection, stage-delegation-reconcile, bolt-dag-plan, loop-state-resume,
  worker-permission-profile, subagent-backend-capabilities
- human-interface/coordinator-inbox, decision-kind-rules, decision-record, worker-human-only-guard,
  subagent-needs-decision, orca-question-bridge
- git-model/single-merge-integration, session-bolt-on-topic

### Enables
- parallel-execution-guide
- memory-practice-pointers

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `memory-bank/execution.yaml` absent | Skill states that defaults apply (`max_parallel_bolts: 5`) and points to the configuration page |
| Orca unreachable | Skill follows the backend printed by `aidlc-run start` (fallback `subagent`); forced `orca` refusal (exit 3) is shown to the developer |
| `aidlc-run next` returns no ready bolt while bolts are running | Skill waits for events; it does not start a blocked bolt and shows the reasons printed by `next` |
| Developer passes `--bolt-id` | Single bolt runs through the same `start`/`finish` commands with `session` or the selected backend |
| Model selection not set up | Existing one-line notice kept; the loop still runs |

## Out of Scope

- Code of `aidlc-run`, `aidlc-git`, `aidlc-gate`, `bolt-complete.cjs` (other units)
- Inception and operations skills (inception-operations-git-skills)
- User documentation pages (parallel-execution-guide)
