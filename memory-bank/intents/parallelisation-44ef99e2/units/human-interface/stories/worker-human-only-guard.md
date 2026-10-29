---
id: worker-human-only-guard
unit: human-interface
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: human-interface-autonomy-44ef99e2
implemented: true
---

# Story: worker-human-only-guard

## User Story

**As a** developer delegating bolts to Orca workers and subagents
**I want** the hook to refuse human-only decisions in any worker, whether or not the hook input carries `agentId`
**So that** a worker can only ask, and checkpoints, dispositions and level changes are recorded by the coordinator

## Acceptance Criteria

- [ ] **Given** hook input without `agent_id` and the hook process environment `AIDLC_ROLE=worker`, **When**
  `aidlc-hook pre-tool-use` receives a Bash command running each of `aidlc-gate checkpoint`, `resume`, `abort`,
  `budget`, `finding accept`, `conflict resolve`, `lock --upstream` in each form (bare, `integrations/specsmd/bin/...`,
  `"$CLAUDE_PROJECT_DIR"/integrations/specsmd/bin/...`, `node .../aidlc-gate`), **Then** stdout is a deny document whose
  reason names the command and says it is recorded by the coordinator session, and the hook exits 0
- [ ] **Given** `AIDLC_ROLE=worker`, **When** a Bash command runs `aidlc-gate` with `--approved-by`,
  `--approved-by=<x>` or `--decided-by` on any subcommand (including one not listed above), **Then** it is denied
- [ ] **Given** `AIDLC_ROLE=worker`, **When** a Bash command runs `aidlc-run answer`, `aidlc-run inbox` or
  `aidlc-run autonomy set`, **Then** it is denied; `aidlc-run ask`, `aidlc-run autonomy get` and
  `aidlc-run decide-allowed` are allowed
- [ ] **Given** hook input with `agent_id` (subagent backend, `AIDLC_ROLE` unset because the subagent inherits the
  coordinator environment), **When** the same commands run, **Then** they are denied exactly as for
  `AIDLC_ROLE=worker`
- [ ] **Given** no `agent_id` and `AIDLC_ROLE` unset, empty or `coordinator`, **When** the same commands run, **Then**
  the hook prints nothing and they are allowed; **Given** any other non-empty `AIDLC_ROLE` value (for example `Worker`),
  **Then** the caller is treated as a worker (fail closed)
- [ ] **Given** a worker worktree with no active bolt state, **When** a human-only command runs, **Then** it is still
  denied: the worker check runs before the "no active bolt, only git rules" return of `checkBash`
- [ ] **Given** the test suite, **When** it runs, **Then** one table-driven test covers three callers - Orca worker
  (`AIDLC_ROLE=worker`, no `agent_id`), subagent (`agent_id` + `agent_type`), coordinator (neither) - for every command
  above, and the environment reaches the rules through an injected `HookEnv` field, not through `process.env` inside
  the rules
- [ ] **Given** the list of human-only commands, **When** the hook and the docs read it, **Then** there is one list:
  `HUMAN_ONLY_GATE_COMMANDS` in `src/hook/types.ts` and `humanOnlyCommand` in `src/hook/bash-rules.ts` no longer
  diverge (the list in `types.ts` lacks `budget` and `lock --upstream` today)
- [ ] **Given** any Bash tool call, including the coordinator session, **When** it runs `aidlc-run autonomy set` with a level higher than the level in effect (`supervised` < `assisted` < `autonomous`), **Then** the hook denies it as human-only with a message to run it from the terminal (`!`); lowering the level is allowed to the coordinator (CP3 decision 2)

## Technical Notes

- Current check: `integrations/specsmd/src/hook/bash-rules.ts:870-878` applies only when `ctx.caller.agentId` is set,
  and only after `ctx.views.length === 0` returned early at `bash-rules.ts:840-842`.
- `Caller` is defined in `src/hook/path-rules.ts:18` and built in `src/hook/pre-tool-use.ts:102-105`; `HookEnv`
  (`pre-tool-use.ts:17-23`) is built in `src/hook/hook-cli.ts:60` and gets a `vars` field (environment snapshot)
  filled from `process.env` only in `hook-cli.ts`.
- `AIDLC_ROLE=worker` is set by the runner for every worker launch (`bolt-runner-contract`); the spike stories
  (`orca-backend-capabilities`, `subagent-backend-capabilities`) record whether the variable reaches the hook process
  in each backend. If it does not reach a subagent, `agent_id` remains the subagent signal.
- An assignment inside the command (`AIDLC_ROLE=coordinator aidlc-gate ...`, `env -u AIDLC_ROLE ...`) does not change
  the hook process environment, so it cannot lift the denial.
- Existing tests to extend: `src/hook/bash-rules-budget.test.ts` (forms), `src/hook/bash-rules-upstream.test.ts`,
  `src/hook/pre-tool-use-agent.test.ts`.

## Dependencies

### Requires
- bolt-runner-contract (bolt-execution): `AIDLC_ROLE=worker` in the worker environment
- orca-backend-capabilities, subagent-backend-capabilities (bolt-execution spike): environment visible to hooks
- decision-record (`--decided-by` exists)

### Enables
- coordinator-inbox, orca-question-bridge, subagent-needs-decision (workers can only ask)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Unparsable command line containing `aidlc-gate` or `aidlc-run` from a worker | Denied (fail closed), reason "cannot be parsed" |
| `bash -c "aidlc-gate checkpoint ..."` or `sh -c` from a worker | Denied like the direct form |
| Read-only gate commands (`aidlc-gate status`, `report`, `decide --json`) from a worker | Allowed |
| `AIDLC_ROLE=coordinator` set in a worker by a broken launcher | Allowed by the hook; the runner contract test guards the launch environment |
| Coordinator runs the command with `cd <bolt-worktree> && aidlc-gate checkpoint ...` | Allowed |
| Hook called with `AIDLC_ROLE=worker` for a `Write` to a gate state file | Unchanged path rules apply; not part of this story |

## Out of Scope

- Push and MR/PR guard (already human-only in the git rules)
- Permission profiles of workers (`worker-permission-profile` in bolt-execution)
- Local prompts in workers (`question-event-log`)
