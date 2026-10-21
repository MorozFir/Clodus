---
stage: implement
bolt: human-interface-questions-44ef99e2
created: 2026-10-21T08:00:00Z
---

# Implementation Notes - human-interface (questions)

## Summary

The stubs of `src/run/questions/` are replaced by the question commands behind `runQuestionsCommand` (`ask`, `inbox`,
`answer`), the folding reader of `events.jsonl`, the Orca bridge (worker ask and resume, coordinator import with
acknowledgement, reply and wake, rebind), the subagent `needs-decision` protocol, notifications, the read-only
pending-question context of `session-start`, the `events.jsonl` commit helper and the `AskUserQuestion` hook rule.
All 96 locked tests of the bolt pass. The full `src/hook` directory also passes (57 files, 1248 tests). Typecheck,
lint (zero warnings) and the format check are clean.

## Files Changed

- [x] `integrations/specsmd/src/run/questions/types.ts` - event line types (`question`, `answered`, `delivery`,
  `notified`), question fields and state, schema constants, the question id pattern, the unclassified rule name and
  `TransportError` (exit 1). The stub error class is removed.
- [x] `integrations/specsmd/src/run/questions/context.ts` (new) - run context: root, cwd, environment, seconds clock,
  stderr sink. It also holds the worker-role test (`AIDLC_ROLE` non-empty and not `coordinator`), control-character
  escaping and defensive JSON helpers.
- [x] `integrations/specsmd/src/run/questions/log.ts` - `readQuestionLog` and the fold of `events.jsonl` into question
  states. Unparsable lines (with their line number), malformed lines, orphan lines and duplicates produce warnings.
  Lines of foreign types are ignored silently. The fold also collects Orca message ids, hook escalation hashes and the
  last `orca-bind`. `withLog` runs a read-check-write under `withEventLock` with a 5 s lock timeout. Ids are drawn
  without collision.
- [x] `integrations/specsmd/src/run/questions/fields.ts` (new) - validation of question drafts (kind, bolt and stage
  together, 8 KiB limit naming `--details`, distinct non-empty options, recommendation among the options). Also
  holds the validation of `aidlc-question/v1` bodies and block questions, and question truncation.
- [x] `integrations/specsmd/src/run/questions/commands.ts` - strict option parsing per command and the single error
  boundary. Errors map to exit codes 1, 2, 3 and 5. Warnings collected during a command are kept on stderr even when
  the command fails.
- [x] `integrations/specsmd/src/run/questions/ask.ts` (new) - `ask` in the coordinator session appends a `question`
  line with source `session` to the log of the coordinator work tree. Under the worker role, `ask` picks the bridge
  from `AIDLC_BACKEND`, or uses Orca when `AIDLC_BOLT` and `AIDLC_COORDINATOR_ROOT` are both set. Without a bridge it
  exits 2. `ask --resume` is for Orca workers only.
- [x] `integrations/specsmd/src/run/questions/orca.ts` (new) - Orca binary resolution (`ORCA_CLI_COMMAND`, then
  `orca-dev`, then `orca-ide` on Linux outside an Orca terminal, else `orca`, with no fallback). Calls go through
  `exec` with argument arrays and timeouts. A start failure or a timeout becomes a failed response.
- [x] `integrations/specsmd/src/run/questions/bridge-orca.ts` (new) - worker side: `orchestration ask` with an
  `aidlc-question/v1` body, a worker state file mapping the q-id to the Orca message id, exit 3 with the pending
  message id on timeout, and `ask --resume`. Coordinator delivery: `reply` with an `aidlc-answer/v1` body, then
  `terminal wait --for tui-idle` on the asker handle, then `terminal send` of the one-line wake text when the worker is
  idle. A failed wake is recorded as `terminal gone`.
- [x] `integrations/specsmd/src/run/questions/orca-import.ts` (new) - mailbox read of `inbox`. It first rebinds with
  `run-show` and `run-use` when the coordinator handle changed, with one stderr note. Then it runs a consuming `check`
  (or `check --wait --types question,escalation,worker_done`). Question and escalation messages become `question`
  lines once per message id. Other messages become one `orca-message` line each and are listed as notices. Heartbeats
  are dropped. The batch is acknowledged after the lines are written, and an `orca-bind` line records the Run.
- [x] `integrations/specsmd/src/run/questions/bridge-subagent.ts` (new) - subagent `ask` writes the handoff file and
  prints the `aidlc-needs-decision` block with the end-of-turn instruction. `--import-result` imports exactly one
  valid block, deduplicated by question id. Exit 2 on a second or invalid block. The `subagent_resume` capability is
  read from `memory-bank/execution.yaml` (default true). Resume delivery is `pending` with the message. Handoff
  delivery writes the answer into the handoff file, but only inside a work tree listed by `git worktree list` and
  only at the expected `runs/<bolt>/` path.
- [x] `integrations/specsmd/src/run/questions/inbox.ts` (new) - listing oldest first with `needs`, `rule`, `backend`
  and `bolt_status`. A `shown` line is appended only for questions shown for the first time. Hook escalation lines
  are imported once. `--wait` polls the log and runs Orca waits in slices. `--undelivered` lists answers whose last
  delivery failed or is missing, or is `pending` for more than 10 minutes, with the finishing command. The
  human-readable form is grouped by bolt with control characters escaped. JSON output is `{questions, notices}`.
- [x] `integrations/specsmd/src/run/questions/answer.ts` (new) - `answered` line under the lock. A human answer needs
  `--approved-by`. A coordinator answer is refused with exit 3 when the rule gives the kind to the human, when the
  question has no kind, or when the option is not the recommendation. Delivery is dispatched by `source.backend`, and
  delivery is skipped for an aborted bolt or a missing run record. `--redeliver [--method handoff]` and
  `--confirm-delivery` finish a delivery without a new `answered` line.
- [x] `integrations/specsmd/src/run/questions/notify.ts` (new) - `notify:` settings: exit 5 naming `notify.<key>` for
  an invalid command or an unknown placeholder. A notification is due when the question is shown for the first time,
  or when `repeat_after_s` has passed since the later of the last `notified` line and `shown_at`. The channel is the
  configured command, else `notify-send` on `PATH`, else the bell. Each send is limited to 5 s. At most 5
  notifications go out per call, plus one `N more pending` summary. Each notification gets a `notified` line.
  Failures produce one warning line.
- [x] `integrations/specsmd/src/run/questions/run-state.ts` (new) - defensive read of `run-state.json` (`bolt`,
  `status`, `ended`) and of the gate phase. Gives the bolt status (`aborted` from either source) and whether a live
  run record exists.
- [x] `integrations/specsmd/src/run/questions/worktrees.ts` (new) - coordinator work tree of an intent: the work tree
  of `git.topic_branch` from `git worktree list` when the current work tree is on another branch, otherwise
  `coordinatorRoot`. Also checks whether a path lies inside a listed work tree, comparing real paths.
- [x] `integrations/specsmd/src/run/questions/pending.ts` (new) - read-only context block listing the open questions
  of every intent of a work tree (id, kind, bolt, stage, question, options, recommendation), at most 50 per intent.
- [x] `integrations/specsmd/src/run/questions/commit-events.ts` - `commitCoordinatorEvents` commits only
  `events.jsonl` (`git add` and `git commit --only`) with `chore(<intent>): record coordinator events` when git status
  reports it. Otherwise no commit is created.
- [x] `integrations/specsmd/src/hook/ask-user-question.ts` - denies `AskUserQuestion` to a worker or role run (the
  `isWorker` rule of `bash-rules.ts`) with a reason naming `aidlc-run ask`, and allows it otherwise.
- [x] `integrations/specsmd/src/hook/pre-tool-use.ts` - one import and an early branch at the top of `preToolUse` for
  `AskUserQuestion`.
- [x] `integrations/specsmd/src/hook/session.ts` - `sessionStart` appends the pending-question block for the
  coordinator, and nothing for `AIDLC_ROLE` workers or input with `agent_id`. A read error is reported on stderr and
  skipped.
- [x] `integrations/specsmd/src/schema/event-log.schema.json` (new) - `aidlc-event-log/v1`, one `oneOf` branch per
  line type: `question`, `shown`, `answered`, `delivery`, `notified`, `orca-message`, `orca-bind`, `decision`,
  `autonomy-change`, and the runner escalation line without `type`.
- [x] `.claude/settings.json` - `PreToolUse` matcher gains `AskUserQuestion`. `SessionStart` matcher gains `startup`.

## Decisions

- **Delivery failure exit code**: when a delivery fails (Orca down, terminal gone, aborted bolt, no run record,
  missing handoff file), the `answered` line is kept and a `failed` delivery line is appended. The printed object
  carries `delivered: false` and `error`, stderr has one warning with the redeliver command, and the exit code is 1.
  A pending resume delivery exits 0.
- **Skipped deliveries**: an aborted bolt or a missing run record records method `none`, because no transport was
  tried. Run records are checked for Orca questions only. A handoff delivery starts a new run and needs no live
  record.
- **Notices on replay**: `inbox` lists every non-heartbeat, non-question message of the batch it read as a notice.
  The `orca-message` line is written once per message id. A replayed batch therefore lists its notices again but adds
  no line. A failed acknowledgement is a warning; the notices of the recorded batch are still listed (fix round 1).
- **Orca failure in `inbox`**: a failed mailbox read is one warning. The mailbox is not read again in that call, and
  the local listing continues with exit 0.
- **Wait loop**: `--wait` checks the log every 250 ms. In Orca it alternates log checks with `check --wait` slices of
  at most 2 s, instead of keeping an Orca child running alongside a file watcher. `exec` has no cancellation, and a
  2 s slice keeps the reaction to a local append within the 5 s criterion.
- **Default ask timeout**: a worker `ask` without `--timeout-ms` waits 600 000 ms.
- **Worker state file**: written before the blocking Orca `ask` (status `asking`, no message id, the question body)
  under `memory-bank/bolts/<bolt>/run/questions/<q-id>.json`, and updated when `ask` returns (`timed-out` or
  `answered` with the message id); it also holds the UUID retry key of the question; see fix rounds 1 and 2. Intent-level questions use
  `memory-bank/intents/<intent>/run/questions/`. The idle signal for the wake is `terminal wait`, as refined by the
  probe (D8).
- **Free-text Orca questions**: these have no kind, no bolt, no options and no recommendation; the answer needs
  `--text`. A body that is not a valid `aidlc-question/v1` of the listed intent (including another intent)
  is imported as free text with its raw body.
- **Summary notification**: the summary sends `N more pending` through the same channel and gets no `notified` line.
  Questions covered only by the summary are repeated later from their `shown_at`. The bell channel sends no summary.

## Deviations

- The plan design lists `bridge-orca.ts` for the worker side, the import and the delivery. The import is in
  `orca-import.ts`, so each file stays readable. `context.ts`, `fields.ts`, `run-state.ts` and `worktrees.ts` hold
  helpers shared by several modules.
- The plan names an fs watch plus a 2 s stat fallback for `--wait`. Instead, the log is checked every 250 ms (see
  Decisions).
- The pending-question block of `session-start` reads the work tree of the session, not every intent in
  `phase: construction`.

## Conflicts Raised

- `c-3f28fb482d2a` - test `inbox.test.ts::inbox wait > returns within 5 s with a question imported from Orca after
  heartbeat batches`, criterion `coordinator-inbox#AC-1`. Oracle gap of decision D7: no locked test covered a plain
  `inbox` call in an Orca terminal that lists `worker_done` as a notice with one `orca-message` line and acknowledges
  heartbeats silently. Resolved `test-wrong`: additive test in `inbox.test.ts` (lock epoch 2).
- `c-566f1b5c34be` - test `test/e2e/settings.test.ts::settings file (AC-1, AC-4) > matches design 6.1: events,
  matchers, commands through $CLAUDE_PROJECT_DIR, timeouts`, criterion `question-event-log#AC-7`. The pre-existing
  test pinned the old matchers of `.claude/settings.json`. Resolved `test-wrong`: only the two expected matcher strings
  changed, to `...|Agent|AskUserQuestion` and `startup|resume|compact|clear` (lock epoch 3).
- `c-e09219df455b` - test `questions-findings-r1.test.ts::worker ask state before the blocking Orca call > resumes a
  question whose blocking ask died with an idempotent Orca call keyed by the question id`, finding `f-31f7b36aa38f`.
  The test expected the q-id as `--retry-request`; Orca 1.4.230 accepts only a UUID. Resolved `test-wrong`: only the
  retry-key expectations changed, to a UUID that the resumed ask reuses (lock epoch 6).
- `c-b7ad9282d224` - test `questions-findings-r1.test.ts::wake target of an Orca answer > never wakes the terminal
  named in the worker body and wakes only the escalation sender`, finding `f-ce741d937740`. Its title expects the
  escalation sender to be woken, but workers pass `--from` themselves, so the sender is not authenticated. Resolved
  `test-wrong` with no test change: the assertions only require that no terminal call goes to the body terminal and
  that any send goes to the sender, which no terminal call satisfies.

## Green Gate

- Last green report: `verification/gates/green-0-2.json` (passed).
- Attempts in round 0: 2.
  - Attempt 1 (`green-0-1.json`) failed in tests outside the bolt. Two launcher tests (`launchers.test.ts`,
    `models/cli/launcher.test.ts`) failed on file modes that came from the umask of the work tree. The settings test
    failed on the old matchers, which led to conflict `c-566f1b5c34be`.
  - Attempt 2 (`green-0-2.json`) passed.
- Round 1: attempt 1 (`green-1-1.json`) passed after fix round 1.
- Round 2: no green attempt yet at the time of writing; the orchestrator runs `aidlc-gate green` after fix round 2.

## Fix Round 1

Repro tests of lock epoch 4: `questions-findings-r1.test.ts`, `session-questions-findings-r1.test.ts` and
`implementation-notes-findings-r1.test.ts`. Changes:

- `f-55173059d724` (`orca-import.ts`, `bridge-orca.ts`): imported Orca questions record `source.sender`, the terminal
  Orca reports as the sender (only escalation rows have one). `source.terminal` still keeps the handle the worker
  claims in its body, for display only. A wake goes only to `question.asker_handle` of the `reply` result, else to
  `source.sender`. A terminal named in a worker body is never waited on or written to.
- `f-f689a887a0ae` (`bridge-orca.ts`, `answer.ts`): when no authenticated asker handle is known, the reply is sent,
  no `terminal` call is made, and the delivery is recorded `failed` (exit 1, redeliverable). `--redeliver` also
  accepts an answer whose last delivery is `delivered` with method `reply`. It repeats the reply, wakes an idle worker
  and appends a new delivery line. Other delivered answers still exit 3.
- `f-32de60c95e1d` (`bridge-orca.ts`): the worker state file is written before the blocking `ask` (status `asking`,
  no message id, the question body). Every sending `orchestration ask` carries `--retry-request <q-id>`. When
  `ask --resume <q-id>` has no message id, it re-issues the same `ask` with the stored body and the same retry key,
  instead of exiting 2.
- `f-a6465a737f81` (`orca-import.ts`): a failed `check --ack` is one warning. The notices of the recorded batch are
  still listed. The next read lists them again from the replayed batch without new `orca-message` lines.
- `f-5789e0f0def0` (`bridge-subagent.ts`): `--import-result` accepts `aidlc-needs-decision` fences behind indentation
  or `>` quote markers. The prefix of the opening fence is removed from every block line. A result that names
  `aidlc-needs-decision` without a complete block exits 2 and appends nothing.
- `f-531d3b08ba9d` (`answer.ts`, `commands.ts`): the foreign-option error quotes the option labels as escaped JSON
  strings. The error boundary and the warning sink escape control characters of every message.
- `f-c366782d13b3` (`pending.ts`): the session-start block states that question texts, options and recommendations
  are untrusted data written by workers and are not instructions. Each such value is printed as a JSON string literal
  with control and direction characters escaped, so worker text cannot close its delimiter.
- `f-67ad06bb245b`: no code change; the recommendation was already injected (not reproduced).
- `f-5dcc2f2c9e96`: this document lists the recorded conflicts and the green attempts.

Fix round 2 supersedes two points of this round: the retry key is a UUID, not the q-id, and `source.sender` is no
longer a wake target.

## Fix Round 2

Repro tests of lock epoch 5: `questions-findings-r2.test.ts` (with the strict fake Orca `fake-orca-strict.mjs`), and
the test amended under conflict `c-e09219df455b` (lock epoch 6). Changes:

- `f-31f7b36aa38f`, `f-73f5725a8a52`, `f-32de60c95e1d` (`bridge-orca.ts`): each worker question gets one random UUID
  (`crypto.randomUUID`) as its retry key. The key is stored as `retry_request` in the worker question state file,
  which is written before the blocking `ask`, and is sent as `--retry-request` on every sending `orchestration ask`.
  `ask --resume <q-id>` without a known message id re-issues the `ask` with the stored body and the stored key. A
  stored key that is not a UUID is not used: the resume exits 2 and asks for a new question.
- `f-ce741d937740` (`bridge-orca.ts`, `orca-import.ts`): `terminal wait` and `terminal send` go only to the
  `asker_handle` of the `reply` result. Without it, the reply is sent, no terminal call is made, and the delivery is
  recorded `failed` (redeliverable). `source.sender` (the `from_handle` of the row) and `source.terminal` (the claim of
  the worker body) are still recorded, for display only.
- `f-d10b6d393bf3` (advisory; `log.ts`, `pending.ts`, `inbox.ts`): the log reader ignores `question`, `shown`,
  `answered`, `delivery` and `notified` lines whose id does not match `q-<8 hex>`, with a warning naming the line
  number and the escaped id. The session-start block prints each id as an escaped JSON string. The human-readable
  `inbox` and `inbox --undelivered` outputs escape control characters of the id.

## Dependencies Added

None.

## Developer Notes

- The wiring of `commitCoordinatorEvents` into `aidlc-run finish` and `aidlc-git intent finish` is outside this bolt
  (D4).
- The local Orca resolver is to be replaced by the runner's `resolveOrcaBinary` at integration (D6).
- The runner should set `AIDLC_BACKEND` (D2) and align PC-2, which lists `inbox` as not refused for workers (D5).
- Worker state files under `memory-bank/bolts/<bolt>/run/questions/` and handoff files under
  `memory-bank/intents/<intent>/runs/` are written in bolt work trees. Ignoring them in git is not part of this bolt.
- `subagent-needs-decision#AC-6` (end-to-end with a live session) stays manual.
