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
  no line.
- **Orca failure in `inbox`**: a failed mailbox read is one warning. The mailbox is not read again in that call, and
  the local listing continues with exit 0.
- **Wait loop**: `--wait` checks the log every 250 ms. In Orca it alternates log checks with `check --wait` slices of
  at most 2 s, instead of keeping an Orca child running alongside a file watcher. `exec` has no cancellation, and a
  2 s slice keeps the reaction to a local append within the 5 s criterion.
- **Default ask timeout**: a worker `ask` without `--timeout-ms` waits 600 000 ms.
- **Worker state file**: written after `ask` returns (`timed-out` or `answered` with the message id) under
  `memory-bank/bolts/<bolt>/run/questions/<q-id>.json`. Intent-level questions use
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

None.

## Green Gate

- Last green report: none yet. The orchestrator runs `aidlc-gate green`.
- Attempts in this round: 0 green gate runs. The bolt test command was run locally: 10 files, 96 tests passed.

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
