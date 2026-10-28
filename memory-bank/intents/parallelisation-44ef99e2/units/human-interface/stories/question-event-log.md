---
id: question-event-log
unit: human-interface
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: human-interface-questions-44ef99e2
implemented: true
---

# Story: question-event-log

## User Story

**As a** coordinator session that routes every question to the developer
**I want** each question to be a structured event in one append-only log per intent, with ask, show and answer times
**So that** no question lives only in a worker terminal, none is lost, and latency can be measured

## Acceptance Criteria

- [ ] **Given** the coordinator session (no `AIDLC_ROLE=worker`), **When**
  `aidlc-run ask --intent <intent> --bolt <bolt> --stage <stage> --kind checkpoint --question "<text>" --option approve --option reject --recommendation approve --json`
  runs, **Then** it exits 0, prints `{"id":"q-<8 hex>"}`, and appends one line
  `{"v":1,"type":"question","id","intent","kind","bolt","stage","question","options":["approve","reject"],"recommendation":"approve","asked_at","source":{"backend":"session","ref":null}}`
  to `memory-bank/intents/<intent>/events.jsonl`
- [ ] **Given** a question in the log, **When** it is shown and answered, **Then** separate lines
  `{"v":1,"type":"shown","id","at"}` and `{"v":1,"type":"answered","id","at","option","text","decided_by","level","rule","approver"}`
  are appended, and the log reader returns for that id `asked_at`, `shown_at` (time of the first `shown` line),
  `answered_at` and `status` (`pending`, `shown`, `answered`)
- [ ] **Given** a `--kind` outside the seven kinds, no `--option`, a `--recommendation` that is not one of the options, or
  `--bolt` without `--stage`, **When** `aidlc-run ask` runs, **Then** it exits 2 and the log is unchanged; `--bolt` and
  `--stage` may both be omitted for an intent-level question (for example `push-mr`)
- [ ] **Given** a log with N lines, **When** any `aidlc-run` command writes to it, **Then** the first N lines are
  byte-identical afterwards (no command rewrites, truncates or reorders the file)
- [ ] **Given** 20 `aidlc-run ask` processes started at the same time for one intent, **When** they finish, **Then** the
  log has 20 new lines, each parses as JSON, and the 20 ids are distinct
- [ ] **Given** a log whose last line is truncated (crash during a write), **When** the reader loads it, **Then** it
  skips the line with a stderr warning naming the line number, and the next append starts on a new line
- [ ] **Given** `AIDLC_ROLE=worker` or hook input with `agent_id`, **When** the tool `AskUserQuestion` is called,
  **Then** `aidlc-hook pre-tool-use` denies it with a reason that names `aidlc-run ask`; the `PreToolUse` matcher in
  `.claude/settings.json` includes `AskUserQuestion`
- [ ] **Given** `AIDLC_ROLE=worker`, **When** `aidlc-run ask` runs, **Then** it does not write `events.jsonl` in the
  worker worktree; it hands the event to the backend bridge named by the run environment (`orca-question-bridge`,
  `subagent-needs-decision`) and exits 2 when no bridge is named
- [ ] **Given** `aidlc-run finish <bolt>` or `aidlc-git intent finish` on the topic branch, **When** `events.jsonl` of the intent has uncommitted lines, **Then** the coordinator commits the file on the topic branch with a Conventional Commit `chore(<intent-id>): record coordinator events` before the command returns (CP3 decision 5)

## Technical Notes

- The append-only writer (lock on `events.jsonl.lock`, `"v":1` per line) comes from `decision-record`; this story adds
  the event types `question`, `shown`, `answered`, `delivery`, `notified` and the reader that folds lines into
  question states (`integrations/specsmd/src/run/events/`).
- Ids: `q-` + 8 lowercase hex from `src/shared/hash.ts` or `crypto.randomBytes`; regenerated on collision with an id
  already in the log.
- Times use the seconds format of `aidlc-gate` (`YYYY-MM-DDTHH:MM:SSZ`), the same as `src/hook/hook-cli.ts`
  `defaultNow`.
- The log is the source of question metrics (count by kind, ask -> show -> answer latency, idle wait) for the
  `process-metrics` unit.
- The log lives in the coordinator worktree (topic branch); workers never write it, which keeps a single writer host
  and avoids merge conflicts on the file when bolt branches integrate.
- `AskUserQuestion` must be added to the matcher at `.claude/settings.json:5`; the rule sits in
  `src/hook/pre-tool-use.ts` next to the `Agent` rules.

## Dependencies

### Requires
- decision-record (event log writer)
- bolt-runner-contract (bolt-execution): `aidlc-run ask` stub, worker environment (`AIDLC_ROLE`, backend, run id)

### Enables
- coordinator-inbox
- orca-question-bridge
- subagent-needs-decision
- pending-question-notification
- process-metrics unit (question metrics)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Question text with newlines, quotes or non-ASCII | Stored JSON-escaped on one line; read back unchanged |
| Question text longer than 8 KiB | Exit 2, the question must be summarized; the details go to a file referenced by `--details <path>` |
| `events.jsonl` missing | Created on first append |
| Lock not acquired within 5 s | Exit 1, nothing appended, message names the lock file |
| Duplicate `--option` values | Exit 2 |
| `answered` line for an id with no `question` line (hand edit) | Reader warns and ignores the orphan line |

## Out of Scope

- Showing and answering questions (`coordinator-inbox`)
- Transport from workers (`orca-question-bridge`, `subagent-needs-decision`)
- Metric computation (`process-metrics` unit)
