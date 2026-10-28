---
id: worker-permission-profile
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: bolt-execution-runner-44ef99e2
implemented: true
---

# Story: worker-permission-profile

## User Story

**As a** developer who talks only to the coordinator terminal
**I want** each worker launched with a permission profile that covers its bolt, and every action outside it turned
into an escalation to the coordinator
**So that** no worker ever stalls on a hidden permission prompt

## Acceptance Criteria

- [ ] **Given** a bolt of type `simple-construction-bolt`, `ddd-construction-bolt`, `spike-bolt` or
  `tdd-verified-construction-bolt`, **When** `aidlc-run start <bolt-id>` runs (not `--dry-run`), **Then**
  `memory-bank/bolts/<bolt-id>/run/permissions.json` is written in the Claude Code settings form confirmed by the spike
  (`permissions.allow`, `permissions.deny`, the permission mode under which a non-allowed call is denied without a
  prompt) and `result.permission_profile` points to it
- [ ] **Given** the profile of a bolt, **When** it is read, **Then** writes are allowed only inside the bolt worktree
  for the paths of the bolt (`memory-bank/bolts/<bolt-id>/`, the `owned_paths`, the unit directory, as computed by
  `stagePaths`), commands are allowed for the build, typecheck, lint and test argv of `memory-bank/verification.yaml`,
  `aidlc-git`, `aidlc-gate`, `aidlc-models`, `aidlc-run ask|finish`, `git add|commit|status|diff|log` in the worktree;
  and `git push`, `gh`, the human-only `aidlc-gate` commands and any write outside the worktree are in `deny`
- [ ] **Given** an Orca worker launched from `launch.argv`, **When** the launch is inspected, **Then** the argv or the
  worker environment carries the profile (for example `--settings <permissions.json>`) and `AIDLC_ROLE=worker`, by
  the mechanism recorded in `evidence/orca-worker-start.md`; for a subagent worker the `spawn` spec carries the agent
  type whose definition sets `tools` and `permissionMode` as recorded in `evidence/subagent-permissions.md`
- [ ] **Given** the `PreToolUse` hook in a worker (hook input with `agent_id` of a bolt worker, or `AIDLC_ROLE=worker`
  in the hook environment), **When** a tool call falls outside the profile of the active bolt, **Then**
  `aidlc-hook pre-tool-use` returns `permissionDecision: "deny"` (never `"ask"`) with a reason that names the action,
  the profile and the instruction to escalate through the coordinator
- [ ] **Given** such a denied call, **When** the hook returns, **Then** one line
  `{"kind":"escalation","bolt":<id>,"stage":<stage or null>,"action":<tool and summarized input>,"reason":<text>,"ts":<ISO>}`
  is appended to `memory-bank/intents/<intent>/events.jsonl` under a lock, and `aidlc-run inbox` (when implemented by
  `human-interface`) shows it in the coordinator terminal
- [ ] **Given** a worker-marked hook call for any other reason that today yields a prompt, **When** the hook runs,
  **Then** no code path of `aidlc-hook` returns `"ask"` for a worker (test over every rule module with a worker caller)
- [ ] **Given** a fixture bolt of each type run in tests with a fake worker that issues the commands of its stages,
  **When** the profile is applied, **Then** every command of the stage is allowed and the out-of-profile probe
  (`git push origin HEAD`) is denied with an escalation line

## Technical Notes

- Stage paths: `integrations/specsmd/src/git/commands/commit-paths.ts:24-49` (`stagePaths`), pathspec form `:55`;
  `owned_paths` read in `src/git/commands/commit-files.ts:124-170`.
- Hook output shapes: `src/hook/output.ts:12-28` (`deny`, `allow`); caller identity `src/hook/input.ts:43`
  (`agentId`), `src/hook/types.ts:14`; human-only check `src/hook/bash-rules.ts:870-877` (extended to workers by
  `worker-human-only-guard`, unit `human-interface`); write guard `src/hook/path-rules.ts:14-63`.
- Commands of the gate: `memory-bank/verification.yaml:58-68` (`ts` profile argv).
- The observed stall (worker on "Do you want to proceed?" with no orchestration message) is the failure this story
  removes; the spike evidence decides the concrete profile form per backend.
- The minimal escalation line is written here because `human-interface-questions-44ef99e2` runs after this bolt; the
  story `question-event-log` owns the full event schema and must keep these fields.

## Dependencies

### Requires
- subagent-backend-capabilities
- orca-backend-capabilities
- bolt-runner-contract

### Enables
- human-interface: question-event-log (escalation events), coordinator-inbox, worker-human-only-guard (worker marker in
  the hook)
- methodology-docs: coordinator-loop-skill

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Bolt without `owned_paths` | Profile allows only the bolt directory and unit directory; code writes escalate |
| `owned_paths` entry with `..` or an absolute path | `aidlc-run start` exits 3 (same rule as `toPathspec`) |
| Event log locked by another writer longer than the lock timeout | Hook still denies; the escalation text goes to stderr of the hook and the deny reason |
| Coordinator session (no worker marker) | Profile rules do not apply; current hook behavior unchanged |
| Read-only verification role inside a worker | Existing role rules of `path-rules.ts` apply in addition to the profile |

## Out of Scope

- Display and answering of escalations (unit `human-interface`)
- Human-only decision guard for workers (story `worker-human-only-guard`)
- Profiles for non-Claude Orca clients
