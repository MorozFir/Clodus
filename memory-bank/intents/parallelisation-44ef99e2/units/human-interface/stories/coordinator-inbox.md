---
id: coordinator-inbox
unit: human-interface
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: human-interface-questions-44ef99e2
implemented: true
---

# Story: coordinator-inbox

## User Story

**As a** developer working only in the coordinator terminal
**I want** every pending question shown there, answered there, delivered to the asking worker, and shown again after a
coordinator restart
**So that** I never look into worker terminals and no question waits unseen

## Acceptance Criteria

- [ ] **Given** two unanswered questions in `events.jsonl`, **When** `aidlc-run inbox --intent <intent> --json` runs in
  the coordinator session, **Then** it exits 0, lists them oldest first with `id`, `kind`, `bolt`, `stage`,
  `question`, `options`, `recommendation`, `asked_at`, `shown_at`, `needs` (`human|coordinator` from
  `decide-allowed`) and `rule`, and appends a `shown` line for each question that had none
- [ ] **Given** the coordinator waits with `aidlc-run inbox --intent <intent> --wait --timeout-ms 900000`, **When** a
  question is appended or imported by a bridge, **Then** the command returns within 5 s with that question and
  `shown_at - asked_at` is under 60 s; on timeout without a question it exits 0 with an empty list
- [ ] **Given** a pending question, **When**
  `aidlc-run answer <q-id> --intent <intent> --option <option> --approved-by "<human>" [--text "<note>"]` runs, **Then**
  it appends an `answered` line with `decided_by: human`, delivers the answer through the bridge of the question
  `source.backend`, appends `{"v":1,"type":"delivery","id","status":"delivered|failed","method","at","error"}`, and
  prints `{"id","delivered","backend","method"}`
- [ ] **Given** `--decided-by coordinator`, **When** `decide-allowed` gives `human` for the question kind at the
  effective level, or the chosen option differs from `recommendation`, **Then** `answer` exits 3 naming the rule, and
  no line is appended
- [ ] **Given** an unknown id it exits 2; **given** an already answered question it exits 3; **given** an option not in
  `options` without `--text` it exits 2; in each case the log is unchanged
- [ ] **Given** an answered question whose delivery failed (worker gone, Orca unreachable), **When**
  `aidlc-run inbox --intent <intent> --undelivered --json` and then `aidlc-run answer <q-id> --redeliver` run, **Then**
  the question is listed, the redelivery uses the recorded answer without a new `answered` line, and a new `delivery`
  line is appended
- [ ] **Given** a coordinator session that ended with two shown and one unshown pending question, **When** a new
  coordinator session starts (`SessionStart` with source `startup`, `resume`, `clear` or `compact`) on the topic
  worktree, **Then** `aidlc-hook session-start` injects all three pending questions (id, kind, bolt, question,
  recommendation) into the session context, and the next `aidlc-run inbox` lists the same three with their first
  `shown_at` unchanged
- [ ] **Given** `AIDLC_ROLE=worker` or hook input with `agent_id`, **When** `aidlc-hook session-start` runs, **Then** it
  does not inject the inbox

## Technical Notes

- Delivery dispatch by `source.backend`: `orca` -> `orca-question-bridge`, `subagent` -> `subagent-needs-decision`,
  `session` -> no transport (status `delivered`, method `session`).
- `SessionStart` matcher at `.claude/settings.json:39` is `resume|compact|clear`; it gets `startup` so a fresh
  coordinator also sees pending questions. The injection extends `src/hook/session.ts` (today it injects the loop state
  of the active bolt).
- Intents to scan on session start: intents with `phase: construction` or pending questions in the coordinator
  worktree (`memory-bank/intents/*/events.jsonl`); the loop state of `loop-state-resume` names the current intent.
- `--wait` watches `events.jsonl` (fs watch plus a 2 s stat fallback) and, when an Orca run is active, the Orca event
  wait of `orca-question-bridge`; it never busy-polls Orca faster than its own `check --wait`.
- The human-readable form (no `--json`) prints one block per question: id, bolt/stage, kind, question, numbered options
  with the recommendation marked, and `needs: human|coordinator`.

## Dependencies

### Requires
- question-event-log
- decision-kind-rules, decision-record
- loop-state-resume (bolt-execution): current intent and run records after restart

### Enables
- orca-question-bridge, subagent-needs-decision (delivery dispatch)
- pending-question-notification

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Two coordinator commands answer the same question at once | One wins under the log lock; the other exits 3 "already answered" |
| Question from a bolt that was aborted meanwhile | Listed with `bolt_status: aborted`; answer allowed, delivery skipped with status `failed`, error `bolt aborted` |
| Question whose run record is missing | Answer recorded, delivery `failed` with `no run record`; listed by `--undelivered` |
| `inbox` called by the coordinator in a bolt worktree cwd | Resolves the coordinator worktree from `git worktree list` and the intent; same output |
| 50 pending questions | All listed; human-readable output groups by bolt |

## Out of Scope

- Transport details of each backend (`orca-question-bridge`, `subagent-needs-decision`)
- Desktop or push notification (`pending-question-notification`)
- The coordinator loop that calls `inbox --wait` (`bolt-execution` scheduler, `methodology-docs` skill)
