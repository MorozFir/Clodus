---
id: decision-record
unit: human-interface
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: human-interface-autonomy-44ef99e2
implemented: true
---

# Story: decision-record

## User Story

**As a** developer auditing what happened in an intent
**I want** every human-decision command to record whether the human or the coordinator decided, under which level and
by which rule, and to refuse a coordinator decision the level does not allow
**So that** delegated decisions are visible and cannot exceed the delegation

## Acceptance Criteria

- [ ] **Given** an intent at level `autonomous` and a bolt in phase `planning`, **When**
  `aidlc-gate checkpoint --bolt <bolt> --name plan --approved-by "<human>" --decided-by coordinator` runs, **Then** it
  exits 0, `checkpoints.plan` in the bolt `state.json` holds `approved_by`, `at`, `decided_by: "coordinator"`,
  `level: "autonomous"`, `rule: "autonomous.checkpoint"`, and one line
  `{"v":1,"type":"decision","id":"d-<8 hex>","intent","bolt","kind":"checkpoint","command":"checkpoint plan","decided_by":"coordinator","level":"autonomous","rule":"autonomous.checkpoint","approver":"<human>","question":null,"at"}`
  is appended to `memory-bank/intents/<intent>/events.jsonl`
- [ ] **Given** an intent at level `assisted`, **When** the same command runs with `--decided-by coordinator`, **Then**
  it exits 2 with `checkpoint is a human decision at level assisted (rule assisted.checkpoint)`, and `state.json` and
  `events.jsonl` are byte-identical to before
- [ ] **Given** no `--decided-by`, **When** any human-decision command runs, **Then** `decided_by` is `human`, `level` is
  the effective level, `rule` is `human`, and the command is allowed at every level as today
- [ ] **Given** each human-decision command of `aidlc-gate` (`checkpoint` approve and `--reject`, `resume`, `abort`,
  `budget`, `finding accept`, `conflict resolve`, `lock --upstream`), **When** it runs with `--decided-by coordinator`,
  **Then** the kind is derived with the table of `decision-kind-rules`, the command is refused with exit 2 when the rule
  says `human`, and on success its own record (`checkpoints.<name>`, `budget_history[]`, conflict `resolution`, ledger
  acceptance, `history[]` event) carries `decided_by`, `level` and `rule`
- [ ] **Given** a decision made by answering a question, **When** the decision line is written, **Then** its `question`
  field holds the question id and the `answered` line of that question carries the same `decided_by`, `level`, `rule`
  and `approver`
- [ ] **Given** a `state.json` or ledger written before this change, **When** `aidlc-gate status`, `report` or
  `complete-check` loads it, **Then** it is accepted and records without the fields are shown as `decided_by: human`
  with `level: unknown`
- [ ] **Given** a bolt with recorded decisions, **When** `aidlc-gate report --bolt <bolt> --json` runs, **Then** it lists
  each decision with `kind`, `decided_by`, `level`, `rule`, `approver`, `at`, and a count of coordinator decisions per
  kind
- [ ] **Given** `--decided-by` with a value other than `human` or `coordinator`, or `--decided-by coordinator` for a bolt
  whose `bolt.md` has no `intent` (level unresolvable), **When** the command runs, **Then** it exits 2 and nothing is
  written

## Technical Notes

- `--approved-by` handling to extend: `src/gate/loop/commands-lifecycle.ts:293-357` (checkpoint),
  `src/gate/loop/commands-control.ts:164-200` (resume, abort), `src/gate/loop/commands-budget.ts:50-92`,
  `src/gate/loop/commands-conflict.ts:92-127` with `src/gate/loop/conflicts.ts:188-210`,
  `src/gate/loop/commands-gates.ts:399-483` (`lock --upstream`); schema in `src/gate/loop/types.ts`,
  `src/gate/loop/state.ts`.
- `approver` stays the `--approved-by` name (the human on whose behalf the coordinator acts); `decided_by` states who
  actually chose. Today the coordinator records `--approved-by "Egor Morozov"` for its own decisions, which hides the
  delegation.
- The `events.jsonl` append-only writer (one JSON object per line, `"v":1`, exclusive lock on
  `events.jsonl.lock`, a newline added first when the file does not end with one) is introduced here and reused by
  `question-event-log`. The file lives in the coordinator worktree (topic branch); the gate resolves it from the intent
  of the bolt and the main worktree path (`git worktree list`), because the gate may run with cwd in a bolt worktree.
- Gate refusals use `UsageError` (exit 2) like other gate refusals (`checkpoint ... is already recorded`).

## Dependencies

### Requires
- autonomy-level-setting
- decision-kind-rules

### Enables
- question-event-log (shared event log writer)
- coordinator-inbox (answer refusal outside the level)
- process-metrics unit (human interactions per autonomy level)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Gate command succeeds but the event log append fails (disk full, lock timeout) | Command exits 1, `state.json` not saved: the state write happens after the log append |
| Level switched between `decide-allowed` and the gate command | Gate re-resolves the level itself; the record carries the level at the gate call |
| `checkpoint --reject` by the coordinator at `autonomous` | Allowed, recorded with `rule: autonomous.checkpoint` |
| `conflict resolve --as spec-wrong --decided-by coordinator` at `autonomous` | Exit 2, `always-human.spec-wrong` |
| Bolt worktree of a worker and coordinator cwd differ | Decision line goes to the coordinator worktree `events.jsonl`, never into the bolt worktree copy |

## Out of Scope

- Who may run the gate commands at all (`worker-human-only-guard`)
- Question and answer events (`question-event-log`, `coordinator-inbox`)
