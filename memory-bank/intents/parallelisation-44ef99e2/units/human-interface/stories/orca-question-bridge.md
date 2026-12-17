---
id: orca-question-bridge
unit: human-interface
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: human-interface-questions-44ef99e2
implemented: true
---

# Story: orca-question-bridge

## User Story

**As a** developer whose bolts run in Orca workers
**I want** a worker question to reach the coordinator inbox through Orca `ask`, and my answer to reach the worker
through `reply` plus a wake of an idle worker
**So that** questions do not sit unread for hours and I never type into a worker terminal by hand

## Acceptance Criteria

- [ ] **Given** a worker with `AIDLC_ROLE=worker` and the Orca backend in its run environment, **When**
  `aidlc-run ask --intent <intent> --bolt <bolt> --stage <stage> --kind checkpoint --question "<text>" --option approve --option reject --recommendation approve`
  runs, **Then** it calls `<orca> orchestration ask` (binary resolved by `orca-binary-resolution`, never bare `orca`
  outside an Orca terminal) with a body `{"schema":"aidlc-question/v1", ...question fields}`, blocks until the reply,
  prints the answer JSON `{"id","option","text","decided_by"}` and exits 0, and the worker worktree has no
  `events.jsonl` change
- [ ] **Given** the Orca `ask` returns on its timeout without a reply, **When** `aidlc-run ask` was started with
  `--timeout-ms <n>` and the time is exceeded, **Then** it exits 3 printing `{"id","status":"pending","message_id"}`;
  **When** `aidlc-run ask --resume <q-id>` runs later, **Then** it waits on the same Orca message id and no second
  question appears in the inbox
- [ ] **Given** an Orca `question` message with an `aidlc-question/v1` body, **When** `aidlc-run inbox --intent <intent>`
  runs in the coordinator, **Then** a `question` line with `source: {"backend":"orca","message_id","terminal","run"}`
  is appended once; running `inbox` again does not append a second line for the same `message_id`
- [ ] **Given** an Orca `question` or `escalation` message without an `aidlc-question/v1` body (free text, permission
  escalation from `worker-permission-profile`), **When** `inbox` imports it, **Then** it appears with `kind: null`,
  `needs: human`, and the raw text as `question`
- [ ] **Given** an answered Orca question whose worker is still blocked in `ask`, **When** `aidlc-run answer` delivers
  it, **Then** it runs `orchestration reply --id <message_id> --body <answer json>` only, and the `delivery` line has
  `method: reply`
- [ ] **Given** an answered Orca question whose worker is idle (its `ask` timed out and its turn ended), **When**
  `aidlc-run answer` delivers it, **Then** it runs `orchestration reply` and then `terminal send --terminal <handle>
  --enter --text "<answer line with q-id>"` and waits for submission confirmation (`--wait-submit 30`); the `delivery`
  line has `method: reply+wake`, and no manual `terminal send` is needed for the worker to continue
- [ ] **Given** the run `coordinator_handle` differs from `$ORCA_TERMINAL_HANDLE` of the coordinator session (session
  restarted), **When** `aidlc-run inbox` runs, **Then** it rebinds the run with `orchestration run-use --id <run>` before
  reading messages and writes a one-line note to stderr
- [ ] **Given** the tests, **When** they run, **Then** a fake Orca binary set through `ORCA_CLI_COMMAND` records argv,
  and the tests assert the argv sequences of the criteria above (ask, import with ack, reply, reply then terminal send,
  run-use) without a running Orca

## Technical Notes

- Practice being encoded: personal memory `model-selection-full-automation.md` (2026-10-15/16): questions unread for
  ~22 h, `orchestration reply` does not wake an idle worker, answer also sent with
  `orca terminal send --terminal <term> --enter --text` confirmed with `--retry-request <id> --wait-submit 30`, stale
  `coordinator_handle` after restart fixed with `run-show` / `run-use`, safety net
  `orchestration check --wait --types question,escalation,worker_done`.
- Orca guide rule: a worker resumes the same message id after an ask timeout (`<orca> skills get orchestration`).
- Idle detection: whether the worker still blocks in `ask` is read from Orca (`terminal read --json` state or the ask
  message status); the exact signal is fixed by the spike `orca-backend-capabilities`.
- Import acknowledges each imported delivery (`check --ack <delivery_id>`) after the `question` line is written, so a
  crash between the two re-imports and the `message_id` check prevents a duplicate.
- Existing Orca argv code: `integrations/specsmd/src/models/delegate/orca.ts:35-48` (bare `orca` today; replaced by
  `orca-binary-resolution`).

## Dependencies

### Requires
- question-event-log, coordinator-inbox
- worker-human-only-guard (the worker cannot record the decision itself)
- orca-backend-capabilities, orca-binary-resolution, bolt-runner-contract (bolt-execution)

### Enables
- FR-6 acceptance on the Orca backend
- process-metrics unit (worker idle time waiting for an answer)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Orca not running at `ask` in a worker | Exit 1 with the Orca error; no retry with another binary |
| Orca not running at `answer` | Answer recorded, `delivery` `failed`; `--redeliver` later |
| Worker terminal closed before the answer | `reply` succeeds, wake fails: `delivery` `failed` with `terminal gone`; coordinator restarts the bolt per `loop-state-resume` |
| Answer text with newlines for `terminal send` | Sent as one line with `\n` escaped; the full answer is in the `reply` body |
| Two workers ask at the same second | Two lines, two ids, both listed |

## Out of Scope

- Starting and stopping Orca workers (`bolt-runner-contract`, `loop-state-resume`)
- Codex or other Orca clients beyond what Orca `ask`/`reply` already supports
