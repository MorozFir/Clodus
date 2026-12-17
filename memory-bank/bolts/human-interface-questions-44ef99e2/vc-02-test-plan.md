---
stage: test
bolt: human-interface-questions-44ef99e2
created: 2026-10-20T18:30:00Z
---

# Test Plan - human-interface (questions)

## Summary

Ten new test files with 95 tests, six of them property tests (fast-check); one manual criterion
(`subagent-needs-decision#AC-6`) and the manual wiring part of `question-event-log#AC-9` (decision D4). Every CLI
criterion is tested through the seam `runQuestionsCommand(argv, ctx)` of `src/run/questions/commands.ts` with
`ctx.env` set explicitly (never the process environment) and fixed times through `ctx.now`; the reader through
`readQuestionLog`, the commit helper through `commitCoordinatorEvents`, the hook criteria through `preToolUse`,
`sessionStart` and `checkAskUserQuestion`. Nothing imports `src/run/*.ts` of the runner bolt.

Orca is replaced by `testdata/human-interface-questions-44ef99e2/fake-orca.mjs`, started through a per-test `/bin/sh`
wrapper that exports `FAKE_ORCA_LOG` (argv log, one JSON line per call) and `FAKE_ORCA_SCENARIO` (answer rules matched
by argv prefix, required and forbidden tokens and a use count) and is passed as `ORCA_CLI_COMMAND` or placed on `PATH`
as `orca` / `orca-ide`. Its output shapes follow the probe evidence of `vc-01-plan.md` (`check` batch with `runId`,
`deliveryId`, `messages`; `ask` with `answer`, `messageId`, `timedOut`; `reply` with `question.asker_handle`;
`terminal wait` satisfied or `error.code: timeout`; `run-show` with `run.coordinator_handle`). Notification programs
are replaced by `fake-notify.mjs` behind the same kind of wrapper (`FAKE_NOTIFY_LOG`, exit code, sleep, stderr);
"notify-send on PATH" uses a `PATH` that holds only the wrapper named `notify-send` and a `git` link. Fixtures disable
notifications in `memory-bank/autonomy.yaml` unless a test is about them, so no desktop notification runs on the host.

Shared fixtures live in `src/run/questions/test-helpers.ts`. Test names are static strings.

## Tests

- `integrations/specsmd/src/run/questions/ask.test.ts` - session ask line and printed id, validation exits 2,
  intent-level question, 8 KiB limit and `--details`, encoding (example and property), lock timeout, worker path with
  the Orca and subagent bridges and exit 2 without a bridge (question-event-log AC-1, AC-3, AC-8, EC-1..EC-5).
- `integrations/specsmd/src/run/questions/log.test.ts` - shown and answered lines and folded times and status (example
  and property), byte-identical prefix (example and property), 20 concurrent asks (example and property), truncated
  line, orphan and foreign lines (question-event-log AC-2, AC-4, AC-5, AC-6, EC-6).
- `integrations/specsmd/src/run/questions/inbox.test.ts` - listing order, fields, `needs`/`rule`, shown lines, worker
  refusal, `--wait` on a local append, on timeout and on an Orca import after heartbeat batches, aborted bolt, missing
  run record, coordinator work tree from a bolt work tree (real git worktrees), 50 questions grouped by bolt, hook
  escalation import (coordinator-inbox AC-1, AC-2, EC-2..EC-5; orca-question-bridge AC-4).
- `integrations/specsmd/src/run/questions/answer.test.ts` - human answer and session delivery, coordinator
  authorisation by the rule table and the recommendation, refusals, concurrent answers, redelivery
  (coordinator-inbox AC-3..AC-6, EC-1).
- `integrations/specsmd/src/run/questions/orca-bridge.test.ts` - worker ask argv and answer, binary resolution, timeout
  and resume, Orca down; import with acknowledgement and deduplication, free text and escalations, two workers in one
  second, rebind with `run-use`; reply only, reply then wake with the exact wake line, newline escaping (example and
  property), Orca down at answer, terminal gone (orca-question-bridge AC-1..AC-8, EC-1..EC-5).
- `integrations/specsmd/src/run/questions/subagent.test.ts` - handoff file and block, result import and its errors,
  resume with confirmation, handoff delivery, pending resume listed after 10 minutes, restart, switch to handoff,
  missing handoff file (subagent-needs-decision AC-1..AC-5, AC-7, EC-1..EC-4).
- `integrations/specsmd/src/run/questions/notify.test.ts` - configured command and placeholders, coordinator questions,
  repeats and default interval, default channel `notify-send` or bell, disabled, failures (exit code, missing program,
  5 s timeout), argv without a shell (example and property), settings validation exit 5, five per call plus summary,
  answered before shown, clock moved back (pending-question-notification AC-1..AC-7, EC-1..EC-4).
- `integrations/specsmd/src/run/questions/commit-events.test.ts` - commit of uncommitted and untracked `events.jsonl`
  with the record message and only that file; no commit when clean (question-event-log AC-9).
- `integrations/specsmd/src/hook/ask-user-question.test.ts` - `AskUserQuestion` denied for `AIDLC_ROLE` workers and
  `agent_id` input (also without a work tree or `cwd`), allowed for the coordinator, `PreToolUse` matcher
  (question-event-log AC-7, subagent-needs-decision EC-5).
- `integrations/specsmd/src/hook/session-questions.test.ts` - pending questions injected for `startup`, `resume`,
  `clear`, `compact` without a shown line, first `shown_at` kept by the next inbox, no injection for workers,
  `SessionStart` matcher (coordinator-inbox AC-7, AC-8).
- `integrations/specsmd/src/run/questions/test-helpers.ts`,
  `integrations/specsmd/testdata/human-interface-questions-44ef99e2/fake-orca.mjs`,
  `integrations/specsmd/testdata/human-interface-questions-44ef99e2/fake-notify.mjs` - fixtures.

## Stubs

- `integrations/specsmd/src/run/questions/types.ts` - `NotImplementedError` (extends `AidlcError`, exit code 1,
  message `<name>: not implemented`), event line types, schema constants, `QuestionState`, `QuestionLog`.
- `integrations/specsmd/src/run/questions/commands.ts` - `runQuestionsCommand(argv, ctx)`, `QuestionsContext`,
  `QuestionsResult`; rejects with `NotImplementedError`.
- `integrations/specsmd/src/run/questions/log.ts` - `readQuestionLog(root, intent): Promise<QuestionLog>`; rejects.
- `integrations/specsmd/src/run/questions/commit-events.ts` - `commitCoordinatorEvents(root, intent)` returning
  `{ committed, sha }`; rejects.
- `integrations/specsmd/src/hook/ask-user-question.ts` - `checkAskUserQuestion(input, vars): Decision`; throws.

The stubs are typed constants (`export const f: (...) => R = () => ...`) so that the strict lint rule on unused
parameters holds without a disable comment; the implementer may turn them into function declarations.
`src/schema/event-log.schema.json` is not created: no criterion is tested against it.

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `. `orca-question-bridge#AC-8` lists the argv-sequence tests of AC-1, AC-3, AC-5,
AC-6 and AC-7.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "question-event-log#AC-1":
    tests:
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask in the coordinator session > appends one question line and prints the id"
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask in the coordinator session > treats AIDLC_ROLE coordinator as the coordinator session"
  "question-event-log#AC-2":
    tests:
      - "integrations/specsmd/src/run/questions/log.test.ts::question lifecycle in the log > appends shown and answered lines and folds asked, shown and answered times with the status"
      - "integrations/specsmd/src/run/questions/log.test.ts::question lifecycle in the log > property: shown_at is the time of the first shown line of the id in any interleaving"
  "question-event-log#AC-3":
    tests:
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask argument validation > exits 2 with the log unchanged for an unknown kind, no option, a foreign recommendation or bolt without stage"
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask argument validation > accepts an intent-level question without bolt and stage"
  "question-event-log#AC-4":
    tests:
      - "integrations/specsmd/src/run/questions/log.test.ts::append-only log > keeps the first N lines byte-identical after ask, inbox and answer"
      - "integrations/specsmd/src/run/questions/log.test.ts::append-only log > property: any sequence of ask, inbox and answer keeps the first N lines byte-identical"
  "question-event-log#AC-5":
    tests:
      - "integrations/specsmd/src/run/questions/log.test.ts::concurrent asks > appends 20 parsable lines with 20 distinct ids for 20 asks started at the same time"
      - "integrations/specsmd/src/run/questions/log.test.ts::concurrent asks > property: k concurrent asks add k parsable lines with k distinct ids"
  "question-event-log#AC-6":
    tests:
      - "integrations/specsmd/src/run/questions/log.test.ts::damaged log lines > skips a truncated last line with a warning naming its line number and appends on a new line"
  "question-event-log#AC-7":
    tests:
      - "integrations/specsmd/src/hook/ask-user-question.test.ts::AskUserQuestion in pre-tool-use > denies AskUserQuestion under AIDLC_ROLE worker with a reason naming aidlc-run ask"
      - "integrations/specsmd/src/hook/ask-user-question.test.ts::AskUserQuestion in pre-tool-use > denies AskUserQuestion for input with agent_id, also outside a work tree, and allows the coordinator"
      - "integrations/specsmd/src/hook/ask-user-question.test.ts::checkAskUserQuestion > decides by the worker role and agent_id"
      - "integrations/specsmd/src/hook/ask-user-question.test.ts::hook matcher > includes AskUserQuestion in the PreToolUse matcher of the project settings"
  "question-event-log#AC-8":
    tests:
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask in a worker > never writes the log of the worker work tree and uses the bridge named by the environment"
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask in a worker > uses the Orca bridge for a runner worker identified by AIDLC_BOLT and AIDLC_COORDINATOR_ROOT"
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask in a worker > exits 2 without writing when no bridge is named"
  "question-event-log#AC-9":
    tests:
      - "integrations/specsmd/src/run/questions/commit-events.test.ts::commit of coordinator events > commits uncommitted lines of events.jsonl on the topic branch with the record message and nothing else"
      - "integrations/specsmd/src/run/questions/commit-events.test.ts::commit of coordinator events > commits a new untracked events.jsonl"
      - "integrations/specsmd/src/run/questions/commit-events.test.ts::commit of coordinator events > creates no commit when events.jsonl has no uncommitted lines"
  "question-event-log#EC-1":
    tests:
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask text encoding > stores text with newlines, quotes and non-ASCII on one line and reads it back unchanged"
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask text encoding > property: any question text up to 8 KiB is stored on one line and read back unchanged"
  "question-event-log#EC-2":
    tests:
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask argument validation > exits 2 for a question longer than 8 KiB and names the details option"
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask argument validation > accepts a question of exactly 8 KiB and a details file reference"
  "question-event-log#EC-3":
    tests:
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask in the coordinator session > creates events.jsonl on the first append"
  "question-event-log#EC-4":
    tests:
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask under the log lock > exits 1 naming the lock file when the lock is not acquired within 5 s"
  "question-event-log#EC-5":
    tests:
      - "integrations/specsmd/src/run/questions/ask.test.ts::ask argument validation > exits 2 for duplicate option values"
  "question-event-log#EC-6":
    tests:
      - "integrations/specsmd/src/run/questions/log.test.ts::damaged log lines > warns about and ignores an answered line without a question line"
      - "integrations/specsmd/src/run/questions/log.test.ts::damaged log lines > ignores foreign lines such as decision and autonomy-change without a warning"
  "coordinator-inbox#AC-1":
    tests:
      - "integrations/specsmd/src/run/questions/inbox.test.ts::inbox listing > lists unanswered questions oldest first with their fields, needs and rule, and appends shown lines"
      - "integrations/specsmd/src/run/questions/inbox.test.ts::inbox listing > refuses inbox and answer under the worker role"
      - "integrations/specsmd/src/run/questions/inbox.test.ts::inbox in an Orca terminal > lists a worker_done notice, records one orca-message line, drops heartbeats and acknowledges the batch once"
  "coordinator-inbox#AC-2":
    tests:
      - "integrations/specsmd/src/run/questions/inbox.test.ts::inbox wait > returns within 5 s with a question appended while it waits"
      - "integrations/specsmd/src/run/questions/inbox.test.ts::inbox wait > exits 0 with an empty list on timeout without a question"
      - "integrations/specsmd/src/run/questions/inbox.test.ts::inbox wait > returns within 5 s with a question imported from Orca after heartbeat batches"
  "coordinator-inbox#AC-3":
    tests:
      - "integrations/specsmd/src/run/questions/answer.test.ts::answer by the human > appends the answered line, delivers through the session backend and prints the delivery"
      - "integrations/specsmd/src/run/questions/answer.test.ts::answer by the human > records a null text without the text option"
  "coordinator-inbox#AC-4":
    tests:
      - "integrations/specsmd/src/run/questions/answer.test.ts::answer by the coordinator > exits 3 naming the rule when the kind is a human decision at the effective level"
      - "integrations/specsmd/src/run/questions/answer.test.ts::answer by the coordinator > exits 3 when the coordinator chooses an option other than the recommendation"
      - "integrations/specsmd/src/run/questions/answer.test.ts::answer by the coordinator > exits 3 for a coordinator answer to an always-human kind and to a question without a kind"
      - "integrations/specsmd/src/run/questions/answer.test.ts::answer by the coordinator > records a coordinator answer with the rule when the rule allows it and the option is the recommendation"
  "coordinator-inbox#AC-5":
    tests:
      - "integrations/specsmd/src/run/questions/answer.test.ts::answer refusals > exits 2 for an unknown id, 3 for an answered question, 2 for a foreign option without text, with the log unchanged"
  "coordinator-inbox#AC-6":
    tests:
      - "integrations/specsmd/src/run/questions/answer.test.ts::redelivery > lists an answered question with a failed delivery and redelivers the recorded answer without a new answered line"
  "coordinator-inbox#AC-7":
    tests:
      - "integrations/specsmd/src/hook/session-questions.test.ts::pending questions at session start > injects all pending questions for startup, resume, clear and compact and the next inbox keeps the first shown_at"
      - "integrations/specsmd/src/hook/session-questions.test.ts::pending questions at session start > includes startup in the SessionStart matcher of the project settings"
  "coordinator-inbox#AC-8":
    tests:
      - "integrations/specsmd/src/hook/session-questions.test.ts::pending questions at session start > injects the inbox for the coordinator but not for AIDLC_ROLE worker or input with agent_id"
  "coordinator-inbox#EC-1":
    tests:
      - "integrations/specsmd/src/run/questions/answer.test.ts::answer refusals > lets exactly one of two concurrent answers win and refuses the other with already answered"
  "coordinator-inbox#EC-2":
    tests:
      - "integrations/specsmd/src/run/questions/inbox.test.ts::inbox and the bolt state > lists a question of an aborted bolt with bolt_status aborted and skips its delivery"
  "coordinator-inbox#EC-3":
    tests:
      - "integrations/specsmd/src/run/questions/inbox.test.ts::inbox and the bolt state > records the answer of a question without a run record and lists it as undelivered"
  "coordinator-inbox#EC-4":
    tests:
      - "integrations/specsmd/src/run/questions/inbox.test.ts::inbox from a bolt work tree > resolves the coordinator work tree from git worktree list and the intent and gives the same output"
  "coordinator-inbox#EC-5":
    tests:
      - "integrations/specsmd/src/run/questions/inbox.test.ts::many pending questions > lists 50 pending questions and groups the human-readable output by bolt"
  "orca-question-bridge#AC-1":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::worker ask through Orca > calls orchestration ask with an aidlc-question body, prints the answer and leaves no events.jsonl"
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::worker ask through Orca > resolves orca-ide outside an Orca terminal and orca inside one, never another binary"
  "orca-question-bridge#AC-2":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::worker ask through Orca > exits 3 with the pending message id on timeout and resumes the same Orca message without a second question"
  "orca-question-bridge#AC-3":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator import from Orca > imports an aidlc-question message once with its Orca source and acknowledges the batch"
  "orca-question-bridge#AC-4":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator import from Orca > imports free text questions and escalations without a kind, needing the human, with the raw text"
      - "integrations/specsmd/src/run/questions/inbox.test.ts::many pending questions > imports a hook escalation line once as a question without a kind that needs the human"
  "orca-question-bridge#AC-5":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator delivery through Orca > only replies to a worker still blocked in ask and records method reply"
  "orca-question-bridge#AC-6":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator delivery through Orca > replies and then wakes an idle worker with terminal send and records the wake method"
  "orca-question-bridge#AC-7":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator import from Orca > rebinds the run with run-use before reading messages when the coordinator handle changed"
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator import from Orca > does not rebind when the run coordinator handle is the session handle"
  "orca-question-bridge#AC-8":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::worker ask through Orca > calls orchestration ask with an aidlc-question body, prints the answer and leaves no events.jsonl"
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator import from Orca > imports an aidlc-question message once with its Orca source and acknowledges the batch"
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator delivery through Orca > only replies to a worker still blocked in ask and records method reply"
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator delivery through Orca > replies and then wakes an idle worker with terminal send and records the wake method"
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator import from Orca > rebinds the run with run-use before reading messages when the coordinator handle changed"
  "orca-question-bridge#EC-1":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::worker ask through Orca > exits 1 with the Orca error when Orca is not running and tries no other binary"
  "orca-question-bridge#EC-2":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator delivery through Orca > records the answer and a failed delivery when Orca is not running, and redelivers later"
  "orca-question-bridge#EC-3":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator delivery through Orca > records a failed delivery with terminal gone when the reply succeeds and the wake fails"
  "orca-question-bridge#EC-4":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator delivery through Orca > escapes newlines of the answer text in the wake line and keeps the full text in the reply body"
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator delivery through Orca > property: the wake line is one line that contains the question id for any answer text"
  "orca-question-bridge#EC-5":
    tests:
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator import from Orca > lists two questions asked by two workers in the same second with two ids"
  "subagent-needs-decision#AC-1":
    tests:
      - "integrations/specsmd/src/run/questions/subagent.test.ts::subagent ask > writes the handoff file, prints the needs-decision block with the end-of-turn instruction and exits 0"
  "subagent-needs-decision#AC-2":
    tests:
      - "integrations/specsmd/src/run/questions/subagent.test.ts::subagent result import > appends one question line with the subagent source and appends nothing on a second import"
  "subagent-needs-decision#AC-3":
    tests:
      - "integrations/specsmd/src/run/questions/subagent.test.ts::subagent result import > prints no decision requested for a result without a block and exits 2 for an invalid block"
  "subagent-needs-decision#AC-4":
    tests:
      - "integrations/specsmd/src/run/questions/subagent.test.ts::subagent delivery > prints the resume message with a pending delivery and confirms it as delivered"
  "subagent-needs-decision#AC-5":
    tests:
      - "integrations/specsmd/src/run/questions/subagent.test.ts::subagent delivery > writes the answer into the handoff file and prints the brief preamble for a new run without resume"
  "subagent-needs-decision#AC-6": { manual: "End-to-end run of a background Claude Code subagent bolt that asks at CP-A in its own worktree, receives the answer by the recorded capability and continues to stage test, with aidlc-gate status showing checkpoints.plan recorded by the coordinator; needs a live Claude Code session, run by the coordinator at CP-C or deferred to methodology-docs-skills-44ef99e2" }
  "subagent-needs-decision#AC-7":
    tests:
      - "integrations/specsmd/src/run/questions/subagent.test.ts::subagent delivery > lists a resume delivery pending for more than 10 minutes with its method and the confirm command"
  "subagent-needs-decision#EC-1":
    tests:
      - "integrations/specsmd/src/run/questions/subagent.test.ts::subagent result import > exits 2 and appends nothing for a result with two needs-decision blocks"
  "subagent-needs-decision#EC-2":
    tests:
      - "integrations/specsmd/src/run/questions/subagent.test.ts::subagent delivery > shows a pending subagent question again after a coordinator restart and delivers it through the handoff file"
  "subagent-needs-decision#EC-3":
    tests:
      - "integrations/specsmd/src/run/questions/subagent.test.ts::subagent delivery > switches a failed resume to the handoff method with redeliver and method handoff without a new answered line"
  "subagent-needs-decision#EC-4":
    tests:
      - "integrations/specsmd/src/run/questions/subagent.test.ts::subagent delivery > exits 1 naming the path when the handoff file is missing at redelivery and keeps the question undelivered"
  "subagent-needs-decision#EC-5":
    tests:
      - "integrations/specsmd/src/hook/ask-user-question.test.ts::AskUserQuestion in pre-tool-use > denies AskUserQuestion for input with agent_id, also outside a work tree, and allows the coordinator"
      - "integrations/specsmd/src/hook/ask-user-question.test.ts::checkAskUserQuestion > decides by the worker role and agent_id"
  "pending-question-notification#AC-1":
    tests:
      - "integrations/specsmd/src/run/questions/notify.test.ts::configured notification command > runs the command once with the placeholders replaced and appends a notified line"
  "pending-question-notification#AC-2":
    tests:
      - "integrations/specsmd/src/run/questions/notify.test.ts::configured notification command > sends nothing for a question the coordinator decides at the effective level"
  "pending-question-notification#AC-3":
    tests:
      - "integrations/specsmd/src/run/questions/notify.test.ts::repeated notification > repeats after repeat_after_s since the last notified line"
      - "integrations/specsmd/src/run/questions/notify.test.ts::repeated notification > uses 1800 s as the default interval"
      - "integrations/specsmd/src/run/questions/notify.test.ts::repeated notification > notifies only once with repeat_after_s 0"
  "pending-question-notification#AC-4":
    tests:
      - "integrations/specsmd/src/run/questions/notify.test.ts::default notification channel > uses notify-send from PATH without a notify block and names the channel"
      - "integrations/specsmd/src/run/questions/notify.test.ts::default notification channel > writes the terminal bell to stderr when notify-send is not on PATH"
      - "integrations/specsmd/src/run/questions/notify.test.ts::default notification channel > sends nothing and appends no line with notify enabled false"
  "pending-question-notification#AC-5":
    tests:
      - "integrations/specsmd/src/run/questions/notify.test.ts::notification failures > keeps inbox output and exit 0, writes one warning and records failed for a non-zero exit"
      - "integrations/specsmd/src/run/questions/notify.test.ts::notification failures > records failed with the error when the command is missing"
      - "integrations/specsmd/src/run/questions/notify.test.ts::notification failures > stops a command that runs longer than 5 s and records failed"
  "pending-question-notification#AC-6":
    tests:
      - "integrations/specsmd/src/run/questions/notify.test.ts::notification arguments > passes a question with shell syntax as one argument without a shell and creates no file"
      - "integrations/specsmd/src/run/questions/notify.test.ts::notification arguments > property: the question text arrives as exactly one argument"
  "pending-question-notification#AC-7":
    tests:
      - "integrations/specsmd/src/run/questions/notify.test.ts::notify settings validation > exits 5 naming notify.command for an invalid command or an unknown placeholder"
  "pending-question-notification#EC-1":
    tests:
      - "integrations/specsmd/src/run/questions/notify.test.ts::notification volume and timing > sends at most 5 notifications per call and one summary of the rest"
  "pending-question-notification#EC-2":
    tests:
      - "integrations/specsmd/src/run/questions/notify.test.ts::default notification channel > records a failed notify-send without falling back to the bell"
      - "integrations/specsmd/src/run/questions/notify.test.ts::notification failures > keeps inbox output and exit 0, writes one warning and records failed for a non-zero exit"
  "pending-question-notification#EC-3":
    tests:
      - "integrations/specsmd/src/run/questions/notify.test.ts::notification volume and timing > does not notify a question answered before it was shown"
  "pending-question-notification#EC-4":
    tests:
      - "integrations/specsmd/src/run/questions/notify.test.ts::repeated notification > sends no burst of repeats when the clock moved backwards"
properties:
  - { ref: "question-event-log#EC-1", test: "integrations/specsmd/src/run/questions/ask.test.ts::ask text encoding > property: any question text up to 8 KiB is stored on one line and read back unchanged" }
  - { ref: "question-event-log#AC-2", test: "integrations/specsmd/src/run/questions/log.test.ts::question lifecycle in the log > property: shown_at is the time of the first shown line of the id in any interleaving" }
  - { ref: "question-event-log#AC-4", test: "integrations/specsmd/src/run/questions/log.test.ts::append-only log > property: any sequence of ask, inbox and answer keeps the first N lines byte-identical" }
  - { ref: "question-event-log#AC-5", test: "integrations/specsmd/src/run/questions/log.test.ts::concurrent asks > property: k concurrent asks add k parsable lines with k distinct ids" }
  - { ref: "orca-question-bridge#EC-4", test: "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator delivery through Orca > property: the wake line is one line that contains the question id for any answer text" }
  - { ref: "pending-question-notification#AC-6", test: "integrations/specsmd/src/run/questions/notify.test.ts::notification arguments > property: the question text arrives as exactly one argument" }
extensions:
  "f-55173059d724":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::wake target of an Orca answer > never wakes the terminal named in the worker body and wakes only the escalation sender"
      - "integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::wake target of an Orca answer > sends no wake and records a failed delivery when no Orca-authenticated handle is known"
  "f-c366782d13b3":
    epoch: 4
    tests:
      - "integrations/specsmd/src/hook/session-questions-findings-r1.test.ts::untrusted question text at session start > marks worker question text as untrusted data and encloses it in a delimiter"
  "f-531d3b08ba9d":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::control characters in answer errors > escapes control characters of worker option labels in the foreign option error"
  "f-f689a887a0ae":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::delivery status of an Orca answer > records a failed delivery when the asker handle is unknown"
      - "integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::delivery status of an Orca answer > redelivers an answer delivered with method reply and wakes the worker with a new delivery line"
  "f-32de60c95e1d":
    epoch: 5
    tests:
      - "integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::retry key of a worker ask > reuses the same UUID retry key when resuming a question whose blocking ask died"
  "f-a6465a737f81":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::acknowledgement failure of an Orca batch > lists the notices of a recorded batch when its ack fails and keeps them on the next call"
  "f-5789e0f0def0":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::needs-decision blocks in a subagent result > imports an indented and a quoted needs-decision block"
      - "integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::needs-decision blocks in a subagent result > exits 2 for a result that names aidlc-needs-decision without a valid block"
  "f-67ad06bb245b":
    epoch: 4
    tests:
      - "integrations/specsmd/src/hook/session-questions-findings-r1.test.ts::recommendation at session start > injects a recommendation that occurs in neither the options nor the kind"
  "f-5dcc2f2c9e96":
    epoch: 4
    tests:
      - "integrations/specsmd/src/run/questions/implementation-notes-findings-r1.test.ts::implementation notes of the bolt > name every recorded conflict and claim neither no conflicts nor no green gate run"
  "f-31f7b36aa38f":
    epoch: 5
    tests:
      - "integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::retry key of a worker ask > sends the first ask with a UUID retry key that the strict Orca accepts and stores it in the question state file"
      - "integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::retry key of a worker ask > reuses the same UUID retry key when resuming a question whose blocking ask died"
      - "integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::retry key of a worker ask > uses a different UUID retry key for each question"

  "f-73f5725a8a52":
    epoch: 5
    tests:
      - "integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::retry key of a worker ask > sends the first ask with a UUID retry key that the strict Orca accepts and stores it in the question state file"
      - "integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::retry key of a worker ask > reuses the same UUID retry key when resuming a question whose blocking ask died"

  "f-ce741d937740":
    epoch: 5
    tests:
      - "integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::wake target limited to the reply asker > sends no terminal call and records a failed delivery when the reply names no asker although the row has a sender terminal"
```

## Properties

- `question-event-log#EC-1`: any question text up to 8 KiB is one line and is read back unchanged -
  `ask.test.ts::ask text encoding > property: any question text up to 8 KiB is stored on one line and read back
  unchanged`; generator: grapheme strings up to 120 graphemes around one of newline, quote, backslash, CRLF, U+2028,
  Cyrillic, NUL.
- `question-event-log#AC-2`: `shown_at` is the `at` of the first `shown` line of the id - `log.test.ts::question
  lifecycle in the log > property: shown_at is the time of the first shown line of the id in any interleaving`;
  generator: interleavings of 1..12 shown lines of two ids with increasing times.
- `question-event-log#AC-4`: the first N lines stay byte-identical - `log.test.ts::append-only log > property: any
  sequence of ask, inbox and answer keeps the first N lines byte-identical`; generator: 1..6 operations from ask, inbox,
  answer on a five-line log with foreign lines and non-ASCII text.
- `question-event-log#AC-5`: k concurrent asks add k parsable lines with k distinct ids - `log.test.ts::concurrent asks
  > property: k concurrent asks add k parsable lines with k distinct ids`; generator: k in 1..20.
- `orca-question-bridge#EC-4`: the wake text is one line with the question id - `orca-bridge.test.ts::coordinator
  delivery through Orca > property: the wake line is one line that contains the question id for any answer text`;
  generator: grapheme strings joined with a newline.
- `pending-question-notification#AC-6`: the question text is exactly one argv element - `notify.test.ts::notification
  arguments > property: the question text arrives as exactly one argument`; generator: grapheme strings without NUL.

## Manual Criteria

- `subagent-needs-decision#AC-6`: needs a live Claude Code session with a background subagent bolt in its own work tree
  that asks at CP-A and continues to stage test after the answer; checked by the coordinator at CP-C or deferred to
  `methodology-docs-skills-44ef99e2`.
- `question-event-log#AC-9` (wiring part, decision D4): calling `commitCoordinatorEvents` from `aidlc-run finish` and
  `aidlc-git intent finish` lies outside this bolt's paths; the helper itself is tested here; the wiring is checked at
  the integration of the runner and `methodology-docs-skills-44ef99e2`.

## Interpretations made by the tests

- `inbox --json` prints either an array of questions or an object with a `questions` array (the helper `listed`
  accepts both); `--undelivered` items carry `method` and the command text
  `aidlc-run answer <q-id> --confirm-delivery`.
- Imported Orca and subagent questions keep the `id` of the `aidlc-question/v1` body or of the block question.
- An aborted bolt (`coordinator-inbox#EC-2`) is represented by a run-state entry with `status: aborted` and a gate
  `state.json` in phase `aborted` both in the coordinator root and in the run's work tree; the implementation may use
  either signal.
- A closed worker terminal is modelled as `terminal wait` and `terminal send` failing with
  `error.code: terminal_not_found`.
- `pending-question-notification#AC-6` uses `$(touch <tmp>/x) ; rm -rf <tmp>/victim` instead of `rm -rf ~`, so a
  defective implementation cannot delete the home directory; the assertion (one argument, no file created, nothing
  removed) is unchanged.
- `subagent-needs-decision#EC-2` is tested as: the question is injected again at session start and listed with its
  first `shown_at`, and the answer reaches the handoff file through `--redeliver --method handoff`.
- `subagent-needs-decision#AC-5`: the handoff file gains an `answer` object with `option`, `text`, `decided_by`.
- Coordinator answers that differ from the recommendation exit 3 with `recommendation` in the message; a coordinator
  answer to a question without a kind exits 3.
- `question-event-log#AC-5` runs 20 concurrent handler calls in one process (I-9); no child-process variant, because a
  conditional variant would need a skip marker.

## Extensions

Tests added in phase `extending-tests` after conflict `c-3f28fb482d2a` (resolved `test-wrong`, additive only; oracle
gap of decision D7 / interpretation I-11 for a plain `inbox` call in an Orca terminal). No finding is involved, so the
`extensions` map stays empty and the test is listed under `coordinator-inbox#AC-1` in the traceability block.

- `c-3f28fb482d2a` (epoch 2): plain inbox in an Orca terminal lists `worker_done` as a notice, writes one
  `orca-message` line, drops heartbeats, acknowledges the batch once and does not duplicate the line on a replay -
  `integrations/specsmd/src/run/questions/inbox.test.ts::inbox in an Orca terminal > lists a worker_done notice, records one orca-message line, drops heartbeats and acknowledges the batch once`
- `c-566f1b5c34be` (epoch 3): amendment of an existing test (conflict resolved `test-wrong`): the expected `PreToolUse`
  matcher gains `AskUserQuestion` (`question-event-log#AC-7`) and the expected `SessionStart` matcher gains `startup`
  (`coordinator-inbox#AC-7`); only the two expected strings changed - `integrations/specsmd/test/e2e/settings.test.ts::settings file (AC-1, AC-4) > matches design 6.1: events, matchers, commands through $CLAUDE_PROJECT_DIR, timeouts`

Fix loop of round 1 (lock epoch 3 in force, tests added in epoch 4):

- `f-55173059d724` (epoch 4): Wake text is typed into a terminal chosen by the asking worker - `integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::wake target of an Orca answer > never wakes the terminal named in the worker body and wakes only the escalation sender`, `integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::wake target of an Orca answer > sends no wake and records a failed delivery when no Orca-authenticated handle is known`
- `f-c366782d13b3` (epoch 4): Worker question text injected into SessionStart context unmarked - `integrations/specsmd/src/hook/session-questions-findings-r1.test.ts::untrusted question text at session start > marks worker question text as untrusted data and encloses it in a delimiter`
- `f-531d3b08ba9d` (epoch 4): Worker-controlled options reach the coordinator terminal unescaped - `integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::control characters in answer errors > escapes control characters of worker option labels in the foreign option error`
- `f-f689a887a0ae` (epoch 4): Idle check of 3 s records delivered although an idle worker is never woken - `integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::delivery status of an Orca answer > records a failed delivery when the asker handle is unknown`, `integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::delivery status of an Orca answer > redelivers an answer delivered with method reply and wakes the worker with a new delivery line`
- `f-32de60c95e1d` (epoch 4): Worker q-id to message-id map written only after the blocking Orca ask returns - `integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::worker ask state before the blocking Orca call > writes the question state file before the Orca ask returns`, `integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::worker ask state before the blocking Orca call > resumes a question whose blocking ask died with an idempotent Orca call keyed by the question id`
- `f-a6465a737f81` (epoch 4): Ack failure after recording a batch drops its notices from the inbox output - `integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::acknowledgement failure of an Orca batch > lists the notices of a recorded batch when its ack fails and keeps them on the next call`
- `f-5789e0f0def0` (epoch 4): Indented or quoted needs-decision block is reported as 'no decision requested' - `integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::needs-decision blocks in a subagent result > imports an indented and a quoted needs-decision block`, `integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::needs-decision blocks in a subagent result > exits 2 for a result that names aidlc-needs-decision without a valid block`
- `f-67ad06bb245b` (epoch 4): Session-start test cannot detect a missing recommendation (not-reproduced: the test passes against the current code; the finding concerns the strength of the locked test, and this test adds the missing assertion) - `integrations/specsmd/src/hook/session-questions-findings-r1.test.ts::recommendation at session start > injects a recommendation that occurs in neither the options nor the kind`
- `f-5dcc2f2c9e96` (epoch 4): Implementation notes report no conflicts and no green run, contradicted by the record - `integrations/specsmd/src/run/questions/implementation-notes-findings-r1.test.ts::implementation notes of the bolt > name every recorded conflict and claim neither no conflicts nor no green gate run` (reads `vc-03-implementation-notes.md` and `verification/conflicts.json`; requested by the gate, which needs a repro test for every selected finding)

Fix loop of round 2 (lock epoch 4 in force, tests added in epoch 5). The strict fake
`integrations/specsmd/testdata/human-interface-questions-44ef99e2/fake-orca-strict.mjs` rejects a `--retry-request`
value that is not a UUID with `invalid_argument`, as Orca 1.4.230 does.

- `f-31f7b36aa38f` (epoch 5): Orca rejects the q-id passed as --retry-request, so every worker ask fails - `integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::retry key of a worker ask > sends the first ask with a UUID retry key that the strict Orca accepts and stores it in the question state file`, `integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::retry key of a worker ask > reuses the same UUID retry key when resuming a question whose blocking ask died`, `integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::retry key of a worker ask > uses a different UUID retry key for each question`
- `f-73f5725a8a52` (epoch 5): Every worker ask now passes --retry-request to orchestration ask without evidence that Orca accepts it there - `integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::retry key of a worker ask > sends the first ask with a UUID retry key that the strict Orca accepts and stores it in the question state file`, `integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::retry key of a worker ask > reuses the same UUID retry key when resuming a question whose blocking ask died`
- `f-32de60c95e1d` (epoch 5, fix attempt 2): Worker q-id to message-id map written only after the blocking Orca ask returns - `integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::retry key of a worker ask > reuses the same UUID retry key when resuming a question whose blocking ask died`. The `extensions` map holds one epoch per finding, so its entry now names the epoch 5 test only; the epoch 4 tests listed above stay in the lock. The epoch 4 test `integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::worker ask state before the blocking Orca call > resumes a question whose blocking ask died with an idempotent Orca call keyed by the question id` asserts the q-id as the retry key and contradicts the UUID key (conflict to be raised by the coordinator).
- `f-ce741d937740` (epoch 5): Wake target trusts Orca from_handle, which workers appear to supply with --from - `integrations/specsmd/src/run/questions/questions-findings-r2.test.ts::wake target limited to the reply asker > sends no terminal call and records a failed delivery when the reply names no asker although the row has a sender terminal`
- `c-e09219df455b` (epoch 6): amendment of a locked test (conflict resolved `test-wrong`): the two `--retry-request` expectations change from the q-id to a UUID, with the resumed ask reusing the key of the first ask (f-31f7b36aa38f); test name and all other assertions unchanged - `integrations/specsmd/src/run/questions/questions-findings-r1.test.ts::worker ask state before the blocking Orca call > resumes a question whose blocking ask died with an idempotent Orca call keyed by the question id`
