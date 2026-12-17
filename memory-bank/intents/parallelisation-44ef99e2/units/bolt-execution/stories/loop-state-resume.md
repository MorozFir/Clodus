---
id: loop-state-resume
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: bolt-execution-scheduler-44ef99e2
implemented: true
---

# Story: loop-state-resume

## User Story

**As a** developer whose coordinator session may restart in the middle of an intent
**I want** the coordinator loop state recorded on disk, resumable, and cleaned up when the loop ends
**So that** a restart loses no bolt run and no worker, worktree or bolt branch is left behind

## Acceptance Criteria

- [ ] **Given** `aidlc-run start` and `aidlc-run finish` calls, **When** they complete, **Then**
  `memory-bank/intents/<intent>/run-state.json` (`schema: aidlc-run-state/v1`) holds one entry per run with `bolt`,
  `backend`, `rule`, `model`, `effort`, `worktree`, `branch`, `handle` (Orca dispatch id or subagent agent id, known
  only after the coordinator executed the launch and set by `aidlc-run state --intent <intent> --bolt <id> --set-handle
  <handle>`), `status` (`starting` until the handle is set, then `running|finished|failed|integrated|cleaned`),
  `started`, `ended`, plus the limits snapshot; every write is atomic under a lock
- [ ] **Given** a state file, **When** `aidlc-run state --intent <intent> --json` runs, **Then** it prints the runs,
  `ready`, `blocked` (with reasons) and `running` as `next` computes them, and exits 0; with no state file it prints an
  empty state and exits 0
- [ ] **Given** a coordinator restart while bolt A runs on `orca` and bolt B runs on `subagent`, **When**
  `aidlc-run state --intent <intent> --json` runs in the new session, **Then** A is reported `running` when the Orca
  worker of its handle is alive (else `lost`), B is reported `lost` (subagents end with the coordinator session), and
  each `lost` run has `resume_hint` naming the bolt's resume point (the bolt stage or `aidlc-gate status --bolt <id>`
  for a verified bolt) so the coordinator restarts it with `aidlc-run start <id> --resume`
- [ ] **Given** a `lost` run, **When** `aidlc-run start <id> --resume` runs, **Then** it reuses the recorded worktree
  and branch (no new branch), writes a new run entry linked by `resumes: <previous run index>`, and exits 3 if the
  worktree no longer exists
- [ ] **Given** an intent whose bolts are all integrated, **When** `aidlc-run cleanup --intent <intent> --json` runs,
  **Then** it stops the Orca workers of finished runs, removes each bolt worktree (`git worktree remove`) and deletes
  each bolt branch with `git branch -d`, marks the runs `cleaned`, prints every removed item, and afterwards
  `git worktree list`, `git branch --list 'bolt/*'` and the Orca worker list contain nothing of the intent
- [ ] **Given** a bolt branch that is not merged into the topic branch, or a worktree with uncommitted changes, **When**
  `cleanup` runs, **Then** that item is kept and listed in `result.kept` with the reason, the other items are removed,
  and the command exits 3; `--bolt <id>` limits cleanup to one bolt
- [ ] **Given** a fixture DAG "A, B independent, C requires A and B" with a fake backend, **When** the loop is driven by
  `next`, `start`, `finish`, integration and `next` again, with a simulated coordinator restart after A and B started,
  **Then** the recorded state shows A and B with overlapping `started`/`ended` intervals, C started after both were
  integrated, and `cleanup` leaves no worktree or branch
- [ ] **Given** the repository `.gitignore`, **When** `git check-ignore memory-bank/intents/<intent>/run-state.json` runs, **Then** the file is ignored; the loop state is local to the machine of the coordinator (CP3 decision 6)

## Technical Notes

- Atomic write and lock: `writeAtomic` and `withLock` in `integrations/specsmd/src/shared/fs-atomic.ts:31,173`.
- Worktree and branch removal goes through `aidlc-git` (git model), not raw git, when it offers a removal command;
  the Orca worker stop uses the binary of `orca-binary-resolution`. Known risk: asynchronous worktree removal by Orca
  (`system-context.md` "External Systems").
- Branch naming `bolt/<bolt-id>` from story `short-bolt-branches`; integration state from
  `integration-state-from-git` (unit `git-model`); merged-ness check uses the same function.
- Observed cleanup practice to automate: release the worker, kill leftover `claude --resume` sessions in the worktree,
  `git worktree remove`, `git branch -d` (personal note "orchestration-sonnet-workers").
- Whether `run-state.json` is committed or git-ignored is decided at the plan stage of the bolt (it is runtime state;
  the event log of `human-interface` lives in the same directory).

## Dependencies

### Requires
- bolt-runner-contract
- bolt-dag-plan
- owned-paths-overlap
- execution-limits
- orca-binary-resolution
- git-model: short-bolt-branches, integration-state-from-git, single-merge-integration

### Enables
- human-interface: coordinator-inbox (restart replay uses the same state directory)
- methodology-docs: coordinator-loop-skill
- process-metrics: execution-question-metrics (run intervals, waves)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| State file corrupted (invalid JSON) | Exit 5 naming the file; no state is overwritten |
| Two coordinator sessions write the state at once | The lock serializes them; the second waits or fails with the lock timeout |
| Orca unreachable during `state` after restart | Orca runs are reported `unknown` with the probe notes, not `lost` |
| Worktree removed by hand before `cleanup` | Item reported as already absent; not an error |
| `cleanup` on an intent with a running bolt | Running bolt items are kept with reason `running` |

## Out of Scope

- Replay of pending questions after restart (story `coordinator-inbox`, unit `human-interface`)
- Integration of finished bolts (unit `git-model`)
- Orchestrating the loop itself in the skill (story `coordinator-loop-skill`)
