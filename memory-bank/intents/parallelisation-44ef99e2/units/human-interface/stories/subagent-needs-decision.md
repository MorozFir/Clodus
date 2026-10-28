---
id: subagent-needs-decision
unit: human-interface
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: human-interface-questions-44ef99e2
implemented: true
---

# Story: subagent-needs-decision

## User Story

**As a** developer running bolts without Orca, as Claude Code background subagents
**I want** a subagent that needs a decision to end with a structured `needs-decision` result that lands in the
coordinator inbox, and to continue with its context after my answer
**So that** the subagent backend asks the same way as Orca workers and never blocks on a prompt nobody sees

## Acceptance Criteria

- [ ] **Given** a subagent bolt run (`AIDLC_ROLE=worker` or `agent_id`, backend `subagent` in the run environment),
  **When** `aidlc-run ask ...` runs, **Then** it writes the handoff file
  `memory-bank/intents/<intent>/runs/<bolt>/needs-decision-<q-id>.json` in the bolt worktree, prints a fenced block
  ```` ```aidlc-needs-decision ```` holding `{"schema":"aidlc-needs-decision/v1","question":{...question fields},"handoff":"<path>"}`
  with the instruction to end the turn with that block, and exits 0
- [ ] **Given** the final result text of a subagent saved to a file, **When**
  `aidlc-run inbox --intent <intent> --import-result <file> --agent-id <id>` runs in the coordinator, **Then** one
  `question` line with `source: {"backend":"subagent","agent_id":"<id>","handoff":"<path>"}` is appended; importing the
  same result again appends nothing
- [ ] **Given** a result without an `aidlc-needs-decision` block, **When** `--import-result` runs, **Then** it exits 0
  printing `no decision requested`; **given** a block that is not valid `aidlc-needs-decision/v1`, **Then** it exits 2
  and nothing is appended
- [ ] **Given** the capability `subagent.resume: true` recorded by the spike, **When** `aidlc-run answer <q-id>` runs
  for a subagent question, **Then** it prints `{"method":"resume","agent_id","message":"<answer text with q-id, option and note>"}`
  and appends `delivery` with `status: pending`; **When** the coordinator has sent the message to the same subagent
  (SendMessage) and runs `aidlc-run answer <q-id> --confirm-delivery`, **Then** a `delivery` line with
  `status: delivered`, `method: resume` is appended
- [ ] **Given** the capability `subagent.resume: false`, **When** `aidlc-run answer <q-id>` runs, **Then** it writes the
  answer into the handoff file and prints `{"method":"handoff","handoff":"<path>","brief_preamble":"Resume bolt <bolt> stage <stage> from handoff <path>"}`
  for a new subagent run of the same bolt and worktree, and the new run reads the answer from the handoff file
- [ ] **Given** a background subagent bolt in its own worktree that asks at CP-A, **When** the answer is delivered by the
  method of the recorded capability, **Then** the bolt continues to stage `test` without a prompt in the subagent, and
  `aidlc-gate status --bolt <bolt>` shows `checkpoints.plan` recorded by the coordinator (end-to-end test, Claude Code
  required)
- [ ] **Given** `aidlc-run inbox --undelivered`, **When** a subagent answer has `delivery` `pending` older than 10 min,
  **Then** it is listed with `method` and the command to finish delivery

## Technical Notes

- The coordinator owns the spawn and resume of subagents (Agent tool, SendMessage); `aidlc-run` only prints specs, as
  for `aidlc-run start` in `bolt-runner-contract` (unit constraint "the coordinator session performs spawns that only it
  can perform").
- The subagent ends when it returns the block; the bolt state stays in its worktree (`state.json` of the gate), and
  the handoff file holds what the next run needs: bolt id, stage, gate phase, question, later the answer.
- Capability source: the result of `subagent-backend-capabilities` (spike) recorded in the execution config owned by
  bolt-execution; this story reads it, it does not detect it.
- The decision behind the answer (for example `aidlc-gate checkpoint`) is recorded by the coordinator in the bolt
  worktree (`cd <worktree> && aidlc-gate ...`), never by the subagent (`worker-human-only-guard`).
- The `SubagentStop` hook (`src/hook/subagent-stop.ts`) may pass the final result path (`agent_transcript_path`,
  `src/hook/types.ts:20`) for the import; whether it does is decided at CP-A of the bolt.

## Dependencies

### Requires
- question-event-log, coordinator-inbox
- worker-human-only-guard
- subagent-backend-capabilities, bolt-runner-contract (bolt-execution)

### Enables
- FR-6 acceptance on the subagent backend
- methodology-docs unit (coordinator loop text for subagent questions)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Subagent returns two `aidlc-needs-decision` blocks | Exit 2: one question per return; nothing appended |
| Coordinator session ends while a subagent question is pending | Subagent is gone; the question is shown again after restart; answer uses the handoff method |
| Resume fails (agent id no longer resumable) | `--confirm-delivery` not run; `answer <q-id> --redeliver --method handoff` switches to a new run with the handoff file |
| Handoff file missing in the worktree at redelivery | Exit 1 naming the path; the question stays answered and undelivered |
| Subagent calls `AskUserQuestion` | Denied by the hook (`question-event-log`) |

## Out of Scope

- Detecting subagent capabilities (spike in bolt-execution)
- Verification roles inside subagent bolts (bolt-execution decision rules)
