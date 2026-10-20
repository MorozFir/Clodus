---
stage: plan
bolt: human-interface-questions-44ef99e2
created: 2026-10-20T14:40:00Z
---

# Plan - human-interface (questions)

## Objective

Deliver question routing to the coordinator terminal: question events and the reader of the intent event log
(`memory-bank/intents/<intent>/events.jsonl`), the handlers of `aidlc-run ask|inbox|answer`
(`src/run/questions/commands.ts`, `runQuestionsCommand(argv, ctx)`), the Orca bridge (worker `ask` -> Orca `ask`,
import into the inbox with acknowledgement, answer -> `reply` plus wake of an idle worker, rebind of a stale
coordinator handle), the subagent `needs-decision` protocol (handoff file, import of the final result, resume or
handoff delivery), replay of pending questions at session start, notification of pending human questions, and the
`AskUserQuestion` denial for workers. Stories: question-event-log, coordinator-inbox, orca-question-bridge,
subagent-needs-decision, pending-question-notification (FR-6).

## Criteria

Copied verbatim from the story files; edge cases from the "Edge Cases" tables as `#EC-<n>`.

### question-event-log

- `question-event-log#AC-1`: **Given** the coordinator session (no `AIDLC_ROLE=worker`), **When** `aidlc-run ask --intent <intent> --bolt <bolt> --stage <stage> --kind checkpoint --question "<text>" --option approve --option reject --recommendation approve --json` runs, **Then** it exits 0, prints `{"id":"q-<8 hex>"}`, and appends one line `{"v":1,"type":"question","id","intent","kind","bolt","stage","question","options":["approve","reject"],"recommendation":"approve","asked_at","source":{"backend":"session","ref":null}}` to `memory-bank/intents/<intent>/events.jsonl`
- `question-event-log#AC-2`: **Given** a question in the log, **When** it is shown and answered, **Then** separate lines `{"v":1,"type":"shown","id","at"}` and `{"v":1,"type":"answered","id","at","option","text","decided_by","level","rule","approver"}` are appended, and the log reader returns for that id `asked_at`, `shown_at` (time of the first `shown` line), `answered_at` and `status` (`pending`, `shown`, `answered`)
- `question-event-log#AC-3`: **Given** a `--kind` outside the seven kinds, no `--option`, a `--recommendation` that is not one of the options, or `--bolt` without `--stage`, **When** `aidlc-run ask` runs, **Then** it exits 2 and the log is unchanged; `--bolt` and `--stage` may both be omitted for an intent-level question (for example `push-mr`)
- `question-event-log#AC-4`: **Given** a log with N lines, **When** any `aidlc-run` command writes to it, **Then** the first N lines are byte-identical afterwards (no command rewrites, truncates or reorders the file)
- `question-event-log#AC-5`: **Given** 20 `aidlc-run ask` processes started at the same time for one intent, **When** they finish, **Then** the log has 20 new lines, each parses as JSON, and the 20 ids are distinct
- `question-event-log#AC-6`: **Given** a log whose last line is truncated (crash during a write), **When** the reader loads it, **Then** it skips the line with a stderr warning naming the line number, and the next append starts on a new line
- `question-event-log#AC-7`: **Given** `AIDLC_ROLE=worker` or hook input with `agent_id`, **When** the tool `AskUserQuestion` is called, **Then** `aidlc-hook pre-tool-use` denies it with a reason that names `aidlc-run ask`; the `PreToolUse` matcher in `.claude/settings.json` includes `AskUserQuestion`
- `question-event-log#AC-8`: **Given** `AIDLC_ROLE=worker`, **When** `aidlc-run ask` runs, **Then** it does not write `events.jsonl` in the worker worktree; it hands the event to the backend bridge named by the run environment (`orca-question-bridge`, `subagent-needs-decision`) and exits 2 when no bridge is named
- `question-event-log#AC-9`: **Given** `aidlc-run finish <bolt>` or `aidlc-git intent finish` on the topic branch, **When** `events.jsonl` of the intent has uncommitted lines, **Then** the coordinator commits the file on the topic branch with a Conventional Commit `chore(<intent-id>): record coordinator events` before the command returns (CP3 decision 5)
- `question-event-log#EC-1`: Question text with newlines, quotes or non-ASCII -> Stored JSON-escaped on one line; read back unchanged
- `question-event-log#EC-2`: Question text longer than 8 KiB -> Exit 2, the question must be summarized; the details go to a file referenced by `--details <path>`
- `question-event-log#EC-3`: `events.jsonl` missing -> Created on first append
- `question-event-log#EC-4`: Lock not acquired within 5 s -> Exit 1, nothing appended, message names the lock file
- `question-event-log#EC-5`: Duplicate `--option` values -> Exit 2
- `question-event-log#EC-6`: `answered` line for an id with no `question` line (hand edit) -> Reader warns and ignores the orphan line

### coordinator-inbox

- `coordinator-inbox#AC-1`: **Given** two unanswered questions in `events.jsonl`, **When** `aidlc-run inbox --intent <intent> --json` runs in the coordinator session, **Then** it exits 0, lists them oldest first with `id`, `kind`, `bolt`, `stage`, `question`, `options`, `recommendation`, `asked_at`, `shown_at`, `needs` (`human|coordinator` from `decide-allowed`) and `rule`, and appends a `shown` line for each question that had none
- `coordinator-inbox#AC-2`: **Given** the coordinator waits with `aidlc-run inbox --intent <intent> --wait --timeout-ms 900000`, **When** a question is appended or imported by a bridge, **Then** the command returns within 5 s with that question and `shown_at - asked_at` is under 60 s; on timeout without a question it exits 0 with an empty list
- `coordinator-inbox#AC-3`: **Given** a pending question, **When** `aidlc-run answer <q-id> --intent <intent> --option <option> --approved-by "<human>" [--text "<note>"]` runs, **Then** it appends an `answered` line with `decided_by: human`, delivers the answer through the bridge of the question `source.backend`, appends `{"v":1,"type":"delivery","id","status":"delivered|failed","method","at","error"}`, and prints `{"id","delivered","backend","method"}`
- `coordinator-inbox#AC-4`: **Given** `--decided-by coordinator`, **When** `decide-allowed` gives `human` for the question kind at the effective level, or the chosen option differs from `recommendation`, **Then** `answer` exits 3 naming the rule, and no line is appended
- `coordinator-inbox#AC-5`: **Given** an unknown id it exits 2; **given** an already answered question it exits 3; **given** an option not in `options` without `--text` it exits 2; in each case the log is unchanged
- `coordinator-inbox#AC-6`: **Given** an answered question whose delivery failed (worker gone, Orca unreachable), **When** `aidlc-run inbox --intent <intent> --undelivered --json` and then `aidlc-run answer <q-id> --redeliver` run, **Then** the question is listed, the redelivery uses the recorded answer without a new `answered` line, and a new `delivery` line is appended
- `coordinator-inbox#AC-7`: **Given** a coordinator session that ended with two shown and one unshown pending question, **When** a new coordinator session starts (`SessionStart` with source `startup`, `resume`, `clear` or `compact`) on the topic worktree, **Then** `aidlc-hook session-start` injects all three pending questions (id, kind, bolt, question, recommendation) into the session context, and the next `aidlc-run inbox` lists the same three with their first `shown_at` unchanged
- `coordinator-inbox#AC-8`: **Given** `AIDLC_ROLE=worker` or hook input with `agent_id`, **When** `aidlc-hook session-start` runs, **Then** it does not inject the inbox
- `coordinator-inbox#EC-1`: Two coordinator commands answer the same question at once -> One wins under the log lock; the other exits 3 "already answered"
- `coordinator-inbox#EC-2`: Question from a bolt that was aborted meanwhile -> Listed with `bolt_status: aborted`; answer allowed, delivery skipped with status `failed`, error `bolt aborted`
- `coordinator-inbox#EC-3`: Question whose run record is missing -> Answer recorded, delivery `failed` with `no run record`; listed by `--undelivered`
- `coordinator-inbox#EC-4`: `inbox` called by the coordinator in a bolt worktree cwd -> Resolves the coordinator worktree from `git worktree list` and the intent; same output
- `coordinator-inbox#EC-5`: 50 pending questions -> All listed; human-readable output groups by bolt

### orca-question-bridge

- `orca-question-bridge#AC-1`: **Given** a worker with `AIDLC_ROLE=worker` and the Orca backend in its run environment, **When** `aidlc-run ask --intent <intent> --bolt <bolt> --stage <stage> --kind checkpoint --question "<text>" --option approve --option reject --recommendation approve` runs, **Then** it calls `<orca> orchestration ask` (binary resolved by `orca-binary-resolution`, never bare `orca` outside an Orca terminal) with a body `{"schema":"aidlc-question/v1", ...question fields}`, blocks until the reply, prints the answer JSON `{"id","option","text","decided_by"}` and exits 0, and the worker worktree has no `events.jsonl` change
- `orca-question-bridge#AC-2`: **Given** the Orca `ask` returns on its timeout without a reply, **When** `aidlc-run ask` was started with `--timeout-ms <n>` and the time is exceeded, **Then** it exits 3 printing `{"id","status":"pending","message_id"}`; **When** `aidlc-run ask --resume <q-id>` runs later, **Then** it waits on the same Orca message id and no second question appears in the inbox
- `orca-question-bridge#AC-3`: **Given** an Orca `question` message with an `aidlc-question/v1` body, **When** `aidlc-run inbox --intent <intent>` runs in the coordinator, **Then** a `question` line with `source: {"backend":"orca","message_id","terminal","run"}` is appended once; running `inbox` again does not append a second line for the same `message_id`
- `orca-question-bridge#AC-4`: **Given** an Orca `question` or `escalation` message without an `aidlc-question/v1` body (free text, permission escalation from `worker-permission-profile`), **When** `inbox` imports it, **Then** it appears with `kind: null`, `needs: human`, and the raw text as `question`
- `orca-question-bridge#AC-5`: **Given** an answered Orca question whose worker is still blocked in `ask`, **When** `aidlc-run answer` delivers it, **Then** it runs `orchestration reply --id <message_id> --body <answer json>` only, and the `delivery` line has `method: reply`
- `orca-question-bridge#AC-6`: **Given** an answered Orca question whose worker is idle (its `ask` timed out and its turn ended), **When** `aidlc-run answer` delivers it, **Then** it runs `orchestration reply` and then `terminal send --terminal <handle> --enter --text "<answer line with q-id>"` and waits for submission confirmation (`--wait-submit 30`); the `delivery` line has `method: reply+wake`, and no manual `terminal send` is needed for the worker to continue
- `orca-question-bridge#AC-7`: **Given** the run `coordinator_handle` differs from `$ORCA_TERMINAL_HANDLE` of the coordinator session (session restarted), **When** `aidlc-run inbox` runs, **Then** it rebinds the run with `orchestration run-use --id <run>` before reading messages and writes a one-line note to stderr
- `orca-question-bridge#AC-8`: **Given** the tests, **When** they run, **Then** a fake Orca binary set through `ORCA_CLI_COMMAND` records argv, and the tests assert the argv sequences of the criteria above (ask, import with ack, reply, reply then terminal send, run-use) without a running Orca
- `orca-question-bridge#EC-1`: Orca not running at `ask` in a worker -> Exit 1 with the Orca error; no retry with another binary
- `orca-question-bridge#EC-2`: Orca not running at `answer` -> Answer recorded, `delivery` `failed`; `--redeliver` later
- `orca-question-bridge#EC-3`: Worker terminal closed before the answer -> `reply` succeeds, wake fails: `delivery` `failed` with `terminal gone`; coordinator restarts the bolt per `loop-state-resume`
- `orca-question-bridge#EC-4`: Answer text with newlines for `terminal send` -> Sent as one line with `\n` escaped; the full answer is in the `reply` body
- `orca-question-bridge#EC-5`: Two workers ask at the same second -> Two lines, two ids, both listed

### subagent-needs-decision

- `subagent-needs-decision#AC-1`: **Given** a subagent bolt run (`AIDLC_ROLE=worker` or `agent_id`, backend `subagent` in the run environment), **When** `aidlc-run ask ...` runs, **Then** it writes the handoff file `memory-bank/intents/<intent>/runs/<bolt>/needs-decision-<q-id>.json` in the bolt worktree, prints a fenced block ```` ```aidlc-needs-decision ```` holding `{"schema":"aidlc-needs-decision/v1","question":{...question fields},"handoff":"<path>"}` with the instruction to end the turn with that block, and exits 0
- `subagent-needs-decision#AC-2`: **Given** the final result text of a subagent saved to a file, **When** `aidlc-run inbox --intent <intent> --import-result <file> --agent-id <id>` runs in the coordinator, **Then** one `question` line with `source: {"backend":"subagent","agent_id":"<id>","handoff":"<path>"}` is appended; importing the same result again appends nothing
- `subagent-needs-decision#AC-3`: **Given** a result without an `aidlc-needs-decision` block, **When** `--import-result` runs, **Then** it exits 0 printing `no decision requested`; **given** a block that is not valid `aidlc-needs-decision/v1`, **Then** it exits 2 and nothing is appended
- `subagent-needs-decision#AC-4`: **Given** the capability `subagent.resume: true` recorded by the spike, **When** `aidlc-run answer <q-id>` runs for a subagent question, **Then** it prints `{"method":"resume","agent_id","message":"<answer text with q-id, option and note>"}` and appends `delivery` with `status: pending`; **When** the coordinator has sent the message to the same subagent (SendMessage) and runs `aidlc-run answer <q-id> --confirm-delivery`, **Then** a `delivery` line with `status: delivered`, `method: resume` is appended
- `subagent-needs-decision#AC-5`: **Given** the capability `subagent.resume: false`, **When** `aidlc-run answer <q-id>` runs, **Then** it writes the answer into the handoff file and prints `{"method":"handoff","handoff":"<path>","brief_preamble":"Resume bolt <bolt> stage <stage> from handoff <path>"}` for a new subagent run of the same bolt and worktree, and the new run reads the answer from the handoff file
- `subagent-needs-decision#AC-6`: **Given** a background subagent bolt in its own worktree that asks at CP-A, **When** the answer is delivered by the method of the recorded capability, **Then** the bolt continues to stage `test` without a prompt in the subagent, and `aidlc-gate status --bolt <bolt>` shows `checkpoints.plan` recorded by the coordinator (end-to-end test, Claude Code required)
- `subagent-needs-decision#AC-7`: **Given** `aidlc-run inbox --undelivered`, **When** a subagent answer has `delivery` `pending` older than 10 min, **Then** it is listed with `method` and the command to finish delivery
- `subagent-needs-decision#EC-1`: Subagent returns two `aidlc-needs-decision` blocks -> Exit 2: one question per return; nothing appended
- `subagent-needs-decision#EC-2`: Coordinator session ends while a subagent question is pending -> Subagent is gone; the question is shown again after restart; answer uses the handoff method
- `subagent-needs-decision#EC-3`: Resume fails (agent id no longer resumable) -> `--confirm-delivery` not run; `answer <q-id> --redeliver --method handoff` switches to a new run with the handoff file
- `subagent-needs-decision#EC-4`: Handoff file missing in the worktree at redelivery -> Exit 1 naming the path; the question stays answered and undelivered
- `subagent-needs-decision#EC-5`: Subagent calls `AskUserQuestion` -> Denied by the hook (`question-event-log`)

### pending-question-notification

- `pending-question-notification#AC-1`: **Given** `memory-bank/autonomy.yaml` with `notify: {enabled: true, command: ["notify-send", "AI-DLC {kind}", "{bolt}: {question}"]}` and a question with `needs: human`, **When** `aidlc-run inbox` shows it for the first time, **Then** the command runs once with the placeholders replaced, and a line `{"v":1,"type":"notified","id","at","channel":"command","status":"ok"}` is appended
- `pending-question-notification#AC-2`: **Given** a question with `needs: coordinator` at the effective level, **When** it is shown, **Then** no notification command runs and no `notified` line is appended
- `pending-question-notification#AC-3`: **Given** a question still pending after `notify.repeat_after_s` (default 1800) since its last `notified` line, **When** `inbox` runs again, **Then** one more notification is sent; with `repeat_after_s: 0` it is sent only once
- `pending-question-notification#AC-4`: **Given** no `notify` block, **When** a human question is shown, **Then** `notify-send` is used when it is on `PATH`, otherwise the terminal bell (`\a`) is written to stderr, and the `notified` line names the channel (`notify-send` or `bell`); **given** `notify.enabled: false`, **Then** nothing is sent and no line is appended
- `pending-question-notification#AC-5`: **Given** the notification command exits non-zero, is missing, or runs longer than 5 s, **When** `inbox` runs, **Then** `inbox` still exits 0 with its normal output, writes one warning to stderr, and the `notified` line has `status: failed` with the error
- `pending-question-notification#AC-6`: **Given** a question text `$(touch /tmp/x) ; rm -rf ~`, **When** the notification command runs, **Then** each argv element is passed to the process directly (no shell), the text arrives as one argument, and no file is created
- `pending-question-notification#AC-7`: **Given** `notify.command` is not a non-empty list of strings or a placeholder other than `{id}`, `{kind}`, `{bolt}`, `{stage}`, `{question}`, `{intent}` is used, **When** the level or settings are resolved, **Then** the command exits 5 naming `notify.command`
- `pending-question-notification#EC-1`: Many questions shown in one `inbox` call -> One notification per question; at most 5 per call, then one summary notification "N more pending"
- `pending-question-notification#EC-2`: Headless host without a desktop session -> `notify-send` fails, `status: failed`; an explicitly configured command never falls back to the bell
- `pending-question-notification#EC-3`: Question answered between show and notify -> No notification
- `pending-question-notification#EC-4`: Clock moved backwards -> Repeat interval uses the later of the stored and current time; no burst of repeats

## Interpretations

- I-1 Seam (coordinator brief, replan 2026-10-20): `aidlc-run` and `cli.ts` belong to `bolt-execution-runner-44ef99e2`.
  This bolt exports `runQuestionsCommand(argv, ctx)` from `src/run/questions/commands.ts`, `argv[0]` is `ask`, `inbox`
  or `answer`, `ctx` is `{ root, now?: () => Date }` plus the optional test-only fields `env` (default
  `process.env`) and `cwd`. Every criterion phrased as "`aidlc-run <cmd>` runs" is tested through this handler; the
  printed JSON is `stdout`, the exit code is `exitCode`. Times are formatted `YYYY-MM-DDTHH:MM:SSZ`.
- I-2 Worker role: a process is a worker when `AIDLC_ROLE` is non-empty and not exactly `coordinator` (the semantics
  of runner PC-1); in the hook also when the input carries `agent_id`. "`AIDLC_ROLE=worker`" in the criteria is that
  test.
- I-3 Bridge named by the run environment (`question-event-log#AC-8`): `AIDLC_BACKEND=orca|subagent`; without it an
  Orca worker launched by the runner is recognised by `AIDLC_BOLT` plus `AIDLC_COORDINATOR_ROOT` (runner PC-10) and
  uses the Orca bridge; otherwise no bridge is named and `ask` exits 2. Decision D2.
- I-4 "shown": a question is shown when `aidlc-run inbox` lists it (JSON or human-readable); `inbox` appends one
  `shown` line per question without one. The session-start injection is read-only (no `shown` line), so the next
  `inbox` keeps the first `shown_at` (`coordinator-inbox#AC-7`).
- I-5 `inbox --wait` returns when at least one question without a `shown` line (or an imported notice) exists and lists
  those; on timeout it prints an empty list. `inbox` without `--wait` lists every pending question (status `pending`
  or `shown`).
- I-6 `needs` and `rule` come from the rule table of `src/autonomy/rules.ts` (`decide(level, kind)`) at the level from
  `resolveLevel`; a question with `kind: null` (free text, escalation) has `needs: human`, rule
  `always-human.unclassified`.
- I-7 `answer` prints one object that is the union of `coordinator-inbox#AC-3` and `subagent-needs-decision#AC-4/AC-5`:
  `{"id","delivered","backend","method"}` plus `agent_id`/`message` (resume) or `handoff`/`brief_preamble` (handoff).
- I-8 `orca-question-bridge#AC-5/AC-6` "worker still blocked in `ask`": read from the worker question state file
  `<worktree>/memory-bank/bolts/<bolt>/run/questions/<q-id>.json` (`status: waiting|timed-out|answered`, `pid`) that
  the worker-side `ask` maintains; `waiting` with a live pid is "blocked" (reply only), anything else is "idle"
  (reply then wake). The worktree comes from the question body and must be a worktree listed by
  `git worktree list --porcelain` of the coordinator root. Decision D8; the probe may refine the signal.
- I-9 `question-event-log#AC-5` "20 processes": 20 concurrent handler invocations in one test (the lock is a lock file,
  so it serialises callers in one process and across processes alike); a second test starts separate Node processes
  only if the built package exists (`dist/`), skipped otherwise.
- I-10 Hook escalation lines of the runner (`{"v":1,"kind":"escalation","bolt","stage","action","reason","ts"}`,
  runner PC-9, no `type`) are pending items: `inbox` imports each once as a `question` line with `kind: null`,
  `question: "<action>: <reason>"`, `source: {"backend":"hook","event":"<sha256 of the line, 16 hex>"}`; delivery of
  an answer to such a question is `delivered` with method `none` (no transport). Decision D9.
- I-11 Orca import (`orca-question-bridge#AC-3/AC-4`): `inbox` in an Orca terminal (`ORCA_TERMINAL_HANDLE` set) reads
  the bound Run with a consuming `check --terminal <handle> --json`, appends a `question` line per `question` or
  `escalation` message (deduplicated by `message_id`), appends an `orca-message` line and lists a notice for every
  other non-heartbeat message (`worker_done`, `status`, ...), drops heartbeats silently, then acknowledges the batch
  (`check --ack <deliveryId>`); `--wait` uses `check --wait --types question,escalation,worker_done` and loops over
  heartbeat-only batches (acknowledged) until a relevant message or the timeout. Decision D7.
- I-12 Rebind (`orca-question-bridge#AC-7`): the run is the last `orca-bind` line of the log (`{"v":1,"type":"orca-bind",
  "run","handle","at"}`, written when `inbox` first reads a Run or rebinds); `run-show --id <run> --json` gives
  `coordinator_handle`; when it differs from `$ORCA_TERMINAL_HANDLE`, `run-use --id <run>` runs before `check`.
- I-13 Coordinator worktree from a bolt worktree cwd (`coordinator-inbox#EC-4`): when `ctx.root` is not checked out on
  the intent's `git.topic_branch`, the worktree of that branch from `git worktree list --porcelain` is used.
- I-14 Run record (`coordinator-inbox#EC-3`): `memory-bank/intents/<intent>/run-state.json`
  (`schema: aidlc-run-state/v1`, runner and scheduler) has no entry for the question's bolt with `ended: null`; read
  defensively (only `runs[].bolt`, `runs[].ended`); intent-level questions and `session`/`hook` questions need no run
  record.
- I-15 `question-event-log#AC-9` and `subagent-needs-decision#AC-6`: see decisions D4 and the manual criteria.
- I-16 Notification "shown for the first time" is the `inbox` call that appends the first `shown` line; repeats are
  sent by later `inbox` calls; the elapsed time is `now - max(last notified at)` and a negative value (clock moved
  back) sends nothing.

## Design

Module `integrations/specsmd/src/run/questions/` (no import from `src/run/*.ts`, which the runner owns; exit codes 0,
1 internal/transport, 2 usage, 3 refused, 5 configuration):

- `commands.ts`: `runQuestionsCommand(argv, ctx)`, strict option parsing (`node:util` `parseArgs`, `--option`
  multiple), error boundary as in `src/autonomy/commands.ts`.
- `types.ts`: event line types `question`, `shown`, `answered`, `delivery`, `notified`, `orca-message`, `orca-bind`,
  question sources `session|orca|subagent|hook`, `aidlc-question/v1`, `aidlc-answer/v1`, `aidlc-needs-decision/v1`.
- `log.ts`: reader and fold (`readQuestionLog(root, intent)` -> question states with `asked_at`, `shown_at`,
  `answered_at`, `status`, deliveries; truncated last line skipped with a warning naming the line; orphan lines
  warned and ignored; unknown types and foreign lines such as `decision`, `autonomy-change` ignored); appends through
  `withEventLock` of `src/autonomy/events.ts` with a 5 s lock timeout, so read-check-write runs in one critical
  section (answer races, id collisions, import deduplication).
- `ask.ts`: validation (kinds from `DECISION_KINDS`, options distinct, recommendation in options, bolt needs stage,
  question <= 8 KiB, `--details <path>`), session path (append), worker path (bridge by I-3, never writes the log).
- `orca.ts`: binary resolver (rule of the orchestration skill: `ORCA_CLI_COMMAND`, `ORCA_DEV_REPO_ROOT` -> `orca-dev`,
  Linux without `ORCA_TERMINAL_HANDLE` -> `orca-ide`, else `orca`; decision D6) and the argv builders and parsers of
  `ask`, `ask --resume`, `check`, `check --wait`, `check --ack`, `reply`, `terminal send`, `run-show`, `run-use`;
  every call through `src/shared/exec.ts` with argument arrays and timeouts.
- `bridge-orca.ts`: worker side (ask with `aidlc-question/v1` body, state file, timeout -> exit 3 pending, resume),
  coordinator side (import with ack, delivery reply / reply+wake, rebind).
- `bridge-subagent.ts`: handoff file, `aidlc-needs-decision` block, `--import-result`, resume / handoff delivery,
  `--confirm-delivery`, capability from `memory-bank/execution.yaml` key `subagent_resume` (decision D3).
- `inbox.ts`: listing, `shown` lines, `--wait` (fs watch plus 2 s stat fallback, Orca wait child process stopped when
  a local append arrives), `--undelivered`, import of hook escalation lines, coordinator worktree resolution,
  `bolt_status`, human-readable rendering with control characters escaped.
- `answer.ts`: `answered` line (human / coordinator authorisation by the rule table, exit 3), delivery dispatch by
  `source.backend`, `--redeliver [--method handoff]`, `--confirm-delivery`.
- `notify.ts`: `notify:` block of `memory-bank/autonomy.yaml` (`enabled`, `command`, `repeat_after_s`), default
  channel `notify-send` on `PATH` else bell, 5 s timeout, at most 5 per call plus one summary, `notified` lines.
- `pending.ts`: pending questions of every intent of a root for the session-start context (read-only).
- `commit-events.ts`: `commitCoordinatorEvents(root, intent)` commits `events.jsonl` on the topic branch with
  `chore(<intent-id>): record coordinator events` when it has uncommitted lines (decision D4).

Hook: `src/hook/ask-user-question.ts` (`checkAskUserQuestion(input, vars)`: deny for a worker with a reason naming
`aidlc-run ask`), wired as the first branch of `preToolUse` in `src/hook/pre-tool-use.ts` (three lines, decision D1);
`src/hook/session.ts` appends the pending-question block for the coordinator (not for `AIDLC_ROLE` worker or
`agent_id`). `.claude/settings.json`: `PreToolUse` matcher gains `AskUserQuestion`, `SessionStart` matcher gains
`startup`. Schema: `src/schema/event-log.schema.json` (`aidlc-event-log/v1`, one `oneOf` branch per line type,
including the existing `decision`, `autonomy-change` and the runner's escalation line).

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default)
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`,
  `integrations/specsmd/**/test-helpers.*`, `integrations/specsmd/test/**`, `integrations/specsmd/vitest.config.*`)
- `stub_files`: `integrations/specsmd/src/run/questions/**`, `integrations/specsmd/src/hook/ask-user-question.ts`,
  `integrations/specsmd/src/schema/event-log.schema.json`
- Non-code outputs of the implement stage: `.claude/settings.json` (matchers)
- Public interfaces touched: `runQuestionsCommand` (CLI `aidlc-run ask|inbox|answer` once the runner registers it);
  event line types of `events.jsonl` and `src/schema/event-log.schema.json`; Orca message bodies `aidlc-question/v1`
  and `aidlc-answer/v1`; handoff file and result block `aidlc-needs-decision/v1`; worker question state file
  `memory-bank/bolts/<bolt>/run/questions/<q-id>.json`; hook `pre-tool-use` (`AskUserQuestion`), hook `session-start`
  (pending questions); `.claude/settings.json` matchers; `notify:` keys of `memory-bank/autonomy.yaml`; exported
  `commitCoordinatorEvents`, `readQuestionLog`, `checkAskUserQuestion`.

### Owned paths extension (requested at CP-A, decision D1)

1. `integrations/specsmd/src/hook/ask-user-question.ts`, `integrations/specsmd/src/hook/ask-user-question.test.ts`
2. `integrations/specsmd/src/hook/session.ts`, `integrations/specsmd/src/hook/session-questions.test.ts`
3. `.claude/settings.json`
4. `integrations/specsmd/src/hook/pre-tool-use.ts` (three-line wiring; owned by the runner, which also edits it:
   coordinator approval needed, the merge is resolved at integration)

## Planned Traceability

Test files (new): `src/run/questions/ask.test.ts`, `src/run/questions/log.test.ts`,
`src/run/questions/inbox.test.ts`, `src/run/questions/answer.test.ts`, `src/run/questions/orca-bridge.test.ts`,
`src/run/questions/subagent.test.ts`, `src/run/questions/notify.test.ts`, `src/run/questions/commit-events.test.ts`,
`src/hook/ask-user-question.test.ts`, `src/hook/session-questions.test.ts`; fixtures and the fake Orca binary
(`fake-orca.mjs`: records argv to a file, answers from a scenario file, set through `ORCA_CLI_COMMAND`) under
`integrations/specsmd/testdata/human-interface-questions-44ef99e2/`. Names are final in `vc-02-test-plan.md`.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `question-event-log#AC-1` | ask.test.ts :: session ask appends one question line, prints id | |
| `question-event-log#AC-2` | log.test.ts :: shown/answered lines and folded times and status | |
| `question-event-log#AC-3` | ask.test.ts :: exit 2 cases (kind, no option, recommendation, bolt without stage), intent-level question | |
| `question-event-log#AC-4` | log.test.ts :: prefix byte-identical after ask, inbox, answer, import (property) | |
| `question-event-log#AC-5` | log.test.ts :: 20 concurrent asks, 20 lines, distinct ids | I-9 |
| `question-event-log#AC-6` | log.test.ts :: truncated last line skipped with warning, next append on a new line | |
| `question-event-log#AC-7` | ask-user-question.test.ts :: denied for AIDLC_ROLE worker and agent_id, allowed for coordinator, matcher includes AskUserQuestion | |
| `question-event-log#AC-8` | ask.test.ts :: worker ask writes no log, uses the named bridge, exit 2 without a bridge | |
| `question-event-log#AC-9` | commit-events.test.ts :: uncommitted lines committed with the message, clean file no commit | wiring into `finish`/`intent finish`: manual (D4) |
| `question-event-log#EC-1..EC-6` | ask.test.ts, log.test.ts | EC-1 property |
| `coordinator-inbox#AC-1` | inbox.test.ts :: two pending, oldest first, fields, needs/rule, shown lines | |
| `coordinator-inbox#AC-2` | inbox.test.ts :: wait returns within 5 s on append and on Orca import; timeout empty list | |
| `coordinator-inbox#AC-3` | answer.test.ts :: answered line, session delivery, delivery line, printed object | |
| `coordinator-inbox#AC-4` | answer.test.ts :: coordinator refused by rule or off-recommendation, exit 3, log unchanged | |
| `coordinator-inbox#AC-5` | answer.test.ts :: unknown id 2, answered 3, foreign option 2, log unchanged | |
| `coordinator-inbox#AC-6` | answer.test.ts :: undelivered listed, redeliver without new answered line | |
| `coordinator-inbox#AC-7` | session-questions.test.ts :: startup/resume/clear/compact inject three pending, inbox keeps first shown_at | |
| `coordinator-inbox#AC-8` | session-questions.test.ts :: no injection for AIDLC_ROLE worker or agent_id | |
| `coordinator-inbox#EC-1..EC-5` | answer.test.ts, inbox.test.ts | EC-4 real git worktrees |
| `orca-question-bridge#AC-1..AC-8` | orca-bridge.test.ts (fake Orca argv sequences) | real Orca behaviour: probe evidence |
| `orca-question-bridge#EC-1..EC-5` | orca-bridge.test.ts | |
| `subagent-needs-decision#AC-1..AC-5`, `#AC-7` | subagent.test.ts | |
| `subagent-needs-decision#AC-6` | manual | end-to-end with Claude Code: a background subagent bolt asks at CP-A; run by the coordinator at CP-C or deferred to methodology-docs-skills |
| `subagent-needs-decision#EC-1..EC-5` | subagent.test.ts, ask-user-question.test.ts (EC-5) | |
| `pending-question-notification#AC-1..AC-7` | notify.test.ts (fake notify command records argv) | |
| `pending-question-notification#EC-1..EC-4` | notify.test.ts | EC-3 by fold order in one call |

## Properties

- `question-event-log#AC-4`: For any sequence of `ask`, `inbox` and `answer` calls on a log of N lines, the first N
  lines SHALL stay byte-identical.
- `question-event-log#AC-5`: For any number k of concurrent `ask` calls (1..20), the log SHALL gain k parsable lines
  with k distinct ids.
- `question-event-log#EC-1`: For any question text of at most 8 KiB (newlines, quotes, non-ASCII), the stored event
  SHALL be one line and the reader SHALL return the text unchanged.
- `question-event-log#AC-2`: For any interleaving of `shown` lines of one id, `shown_at` SHALL be the `at` of the first.
- `orca-question-bridge#EC-4`: For any answer text, the `terminal send` text SHALL be one line that contains the
  question id.
- `pending-question-notification#AC-6`: For any question text, the notification process SHALL receive it as exactly one
  argv element, with no shell.

## Security Surface

- Entry points: `aidlc-run ask|inbox|answer` arguments; Orca message rows (subject, body, payload, handles) written by
  workers; subagent result files (`--import-result`); handoff files and worker question state files in bolt
  worktrees; hook escalation lines; `memory-bank/autonomy.yaml` `notify:`; `run-state.json`; hook input of
  `pre-tool-use` and `session-start`.
- Trust boundaries: worker (Orca or subagent, partially trusted) -> coordinator log, coordinator terminal and the human;
  question text -> notification program and `terminal send`; worker-provided paths (worktree, handoff) -> coordinator
  file reads and writes.
- Sinks: `events.jsonl` (append under lock), coordinator terminal output and session context (control and escape
  characters escaped), `exec` of the Orca binary and the notification program (argument arrays, no shell, timeouts),
  `terminal send` text (one line), handoff file writes (only inside a listed worktree and under
  `memory-bank/intents/<intent>/runs/`), `git commit` of `events.jsonl`.
- Workers cannot record answers: `answer` and `inbox` refuse under the worker role (decision D5); the hook denies
  `AskUserQuestion` to workers.

## Loop budget

- `max_rounds: 4`, `max_extra_rounds: 1`
- Justification: 39 acceptance criteria and 25 edge cases over five stories, a new module with three sinks that cross a
  trust boundary (Orca transport, notification process, terminal input) plus hook changes; the sibling bolt
  `human-interface-autonomy-44ef99e2` needed four rounds. One round more than the default; the extra-round default is
  kept.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `max_rounds` | 4 | see "Loop budget" |
| `stub_files` | see Scope | declared before `aidlc-gate init` |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Binding: CP3 decisions 4 (decisions in the gate state and in
`events.jsonl`), 5 (`events.jsonl` committed by the coordinator at `aidlc-run finish` and `intent finish`), 6
(`run-state.json` git-ignored), 11 (coordinator integrates after `worker_done`); runner PC-1/PC-2 (worker role),
PC-9 (escalation line format), PC-10 (Orca worker environment); spike constraints 8 (idle worker not woken by `reply`)
and 9 (`run-create` rebinds a terminal: only `run-use`, never `run-create`, in the coordinator); coordinator brief:
seam contract, heartbeat filtering, delivery = reply + terminal send, stale handle rebinding.

## Decisions for CP-A

- D1 Owned paths: extend `owned_paths` by the four entries of "Owned paths extension"; the edit of
  `src/hook/pre-tool-use.ts` (runner-owned) is three lines at the top of `preToolUse`. Recommended: approve.
- D2 Bridge naming: `AIDLC_BACKEND=orca|subagent`, fallback to the Orca bridge on `AIDLC_BOLT` + `AIDLC_COORDINATOR_ROOT`;
  the runner adds `AIDLC_BACKEND=subagent` to the subagent command prefix (and may add `AIDLC_BACKEND=orca` to the Orca
  worker command). Recommended: approve and forward to the runner.
- D3 Subagent capability: `subagent_resume: true|false` in `memory-bank/execution.yaml` (default `true`, spike
  `evidence/subagent-resume.md`), read tolerantly here; the bolt that owns `src/schema/execution.schema.json` accepts the
  key. Recommended: approve and forward.
- D4 `question-event-log#AC-9`: `commitCoordinatorEvents(root, intent)` is implemented and tested here; calling it from
  `aidlc-run finish` (runner `finish.ts`) and `aidlc-git intent finish` (git model) is outside this bolt's paths and is
  a follow-up of `methodology-docs-skills-44ef99e2` (or of the runner if it integrates after this bolt). Recommended:
  approve.
- D5 Worker role: `inbox` and `answer` exit 3 under the worker role (story note of pending-question-notification); runner
  PC-2 lists `inbox` as not refused, so the runner aligns PC-2. Recommended: approve and forward.
- D6 Orca binary: a local resolver with the rule of the orchestration skill in `questions/orca.ts`; after both bolts are
  integrated it is replaced by the runner's `resolveOrcaBinary` (follow-up). Recommended: approve.
- D7 `aidlc-run inbox` becomes the consumer of the coordinator's Orca Run mailbox (questions, escalations, notices for
  `worker_done`, heartbeats acknowledged silently); the coordinator loop uses `inbox --wait` instead of its own
  `orchestration check` (documented by methodology-docs-skills). Recommended: approve.
- D8 Idle signal for the wake: worker question state file with pid (I-8). Recommended: approve; refined by the probe.
- D9 Runner escalation lines imported once as `kind: null` questions (I-10). Recommended: approve.
- Loop budget 4/1. Recommended: approve.

## Probe evidence (2026-10-20, coordinator depth 0, `probes/question-bridge.log`)

Run by the coordinator of `run_feed900113b1` with one haiku probe worker (Orca 1.4.230). Closes spike gaps G2 and G3,
G4 in part:

- G3 return: `check --wait --types question --timeout-ms 180000 --json` returned 8.0 s after the wait started, at the
  worker's ask, with a batch of 2 (`heartbeat` 1, `question` 1): the batch is not filtered by type. A second consuming
  `check` without `--ack` returned the same `deliveryId` with `"replayed": true`.
- Question row: `type: "question"`, `from_handle: "dispatch:<ctx>"` (the Dispatch mailbox, not the terminal),
  `to_handle: "run:<run>"`, `subject: "Question"`, `body` = the `--question` text, `payload` = JSON string
  `{"taskId","dispatchId","question","options"}`, `thread_id` = own id.
- Escalation row: `type: "escalation"`, `from_handle: "term_<worker terminal>"`, `subject`/`body` as sent, `payload`
  `{"taskId","dispatchId"}`.
- `ask` timeout: exit 1, stdout `{"ok":true,"result":{"answer":null,"messageId","threadId","timedOut":true,...}}`.
  `ask` answered: exit 0, `result.answer` = the reply body string, `answerMessageId`, `timedOut: false`.
  `ask --resume <messageId>` after the reply returns the stored answer at once (exit 0).
- `reply --id <msg> --body <text> --json`: `result.message` (the reply row, `type: "status"`) and `result.question`
  with `asker_handle` (the worker terminal), `dispatch_id`, `status: "answered"`.
- G2: a reply to a timed-out ask did NOT wake the idle worker within 60 s; `terminal send --terminal <asker> --text
  <line> --enter --wait-submit 30 --json` woke it (`accepted: true`, `stages: ["input_accepted","turn_started"]`) and
  the worker then fetched the answer with `ask --resume`.
- Idle signal: `terminal wait --terminal <asker> --for tui-idle --timeout-ms <n> --json` gives
  `result.wait.satisfied: true` for the idle worker and `ok: false, error.code: "timeout"` while it blocks in `ask`.
- Blocking ask: reply -> ask return 0.18 s.
- G4 (read-only part): `run-show --id <run> --json` gives `result.run.coordinator_handle` (equal to the coordinator's
  `ORCA_TERMINAL_HANDLE` here) and `consumer_generation`; `run-use --id <run> [--json]` binds the calling terminal.
  The rebind after a real restart was done twice by the coordinator in this intent (memory record); not re-run here.

Plan refinements from the evidence:

- D8 refined: the idle signal is `terminal wait --for tui-idle --timeout-ms 3000` on `asker_handle` from the `reply`
  result (satisfied -> idle -> wake; timeout -> blocked -> reply only). The worker-side state file stays only as the
  `q-id` -> `messageId` map for `ask --resume <q-id>`. `orca-question-bridge#AC-5` "reply only" means no
  `terminal send`; the read-only `terminal wait` call is part of the asserted sequence.
- The `aidlc-question/v1` body is passed as `--question <json>`; `source.terminal` of an imported question comes from
  the body field `terminal` (worker `ORCA_TERMINAL_HANDLE`) and is replaced by `asker_handle` of the `reply` result at
  delivery; `source.dispatch` from the payload.
- The wake text is one line `aidlc-answer <q-id>: option <option>[; note: <escaped text>]. Run: aidlc-run ask --resume
  <q-id>`.

## CP-A record

- 2026-10-20: approved by the coordinator at autonomy level `autonomous` (approver Egor Morozov): plan, loop budget
  4/1, D1-D9 as recommended, D8 as refined by the probe evidence. Owned paths extended (D1). D2, D3, D5 forwarded by the
  coordinator to `bolt-execution-runner-44ef99e2`; D4 wiring recorded for `methodology-docs-skills-44ef99e2` / the
  last integration; D6 replacement at integration.
