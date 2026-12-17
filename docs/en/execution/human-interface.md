# Human interface and autonomy levels

[Русский](../../ru/execution/human-interface.md)

## 1. Purpose

This guide describes how the developer takes part in parallel execution: where questions are asked and answered, how an
answer reaches a worker, what is recorded, and which decisions the coordinator may take on its own at each of the three
autonomy levels. The backends and the loop are described in [Parallel bolt execution](guide.md); the keys of the
settings files in [Configuration](configuration.md).

## 2. Components

| Component | Location | Role |
|-----------|----------|------|
| Question commands | `aidlc-run ask`, `aidlc-run inbox`, `aidlc-run answer` | Raise a question (worker), list and wait for questions (coordinator), answer and deliver |
| Autonomy commands | `aidlc-run autonomy get\|set`, `aidlc-run decide-allowed` | Read and set the level; ask who may take a decision |
| Event log | `memory-bank/intents/<intent-id>/events.jsonl` | Append-only log of questions, answers, deliveries, notifications and decisions |
| Project level | `memory-bank/autonomy.yaml` | `default_level`, `history`, `notify` |
| Intent level | key `autonomy:` in the front matter of `memory-bank/intents/<intent-id>/requirements.md` | Level of one intent; wins over the project level |
| Worker markers | environment `AIDLC_ROLE`, `AIDLC_BACKEND`, `AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT` | Set by the runner; mark a process as a worker |
| Guards | `aidlc-gate`, `aidlc-run`, `aidlc-hook pre-tool-use` | Refuse human-only commands for workers |

## 3. Concepts

### 3.1 One place for questions

The coordinator terminal is the only place where questions are shown and answered. A worker never opens a local prompt:
a checkpoint, a finding disposition, a conflict, a denied action or any other question goes to the coordinator with
`aidlc-run ask`. The coordinator reads it with `aidlc-run inbox`, decides who answers (section 4) and answers with
`aidlc-run answer`.

```sh
aidlc-run ask --intent <intent-id> --bolt <bolt-id> --stage <stage> --kind <kind> \
  --question "<text>" --option "<option>" --option "<option>" --recommendation "<option>" [--details "<text>"]
aidlc-run inbox --intent <intent-id> [--wait] [--undelivered]
aidlc-run answer <question-id> --intent <intent-id> --option "<option>" [--text "<note>"] --approved-by "<name>"
```

`--kind` is one of the decision kinds of section 4 and is optional for a question that is not a decision. `inbox` lists
the pending questions oldest first, each with the kind, the stage, who must decide (`needs human` or
`needs coordinator`) and the rule that says so. `inbox --wait` blocks until a new question arrives or the wait of
15 minutes ends. `inbox --undelivered` lists answers whose delivery did not finish.

### 3.2 Delivery of an answer

| Backend of the worker | Question | Answer |
|-----------------------|----------|--------|
| `orca` | `ask` sends an `aidlc-question/v1` message through the Orca mailbox and blocks until the reply (10 minutes by default; on a timeout `ask` exits `3` with the pending message id and `ask --resume <question-id>` waits again without creating a second question) | `answer` sends the reply and, when the terminal of the worker is idle, wakes it with a one-line text that names the question id |
| `subagent` | `ask` writes a handoff file `memory-bank/intents/<intent-id>/runs/<bolt-id>/needs-decision-<question-id>.json` and the worker ends its turn with a result block `aidlc-needs-decision`; the coordinator imports it with `inbox --import-result <file> --agent-id <id>` | `answer` prints the message that continues the same run with its context (`subagent_resume: true`), or writes the answer into the handoff file and prints the preamble of a new run |
| `session` | The coordinator appends the question to the log itself | The coordinator answers in the same session |

A delivery is recorded as `pending`, `delivered` or `failed`. An answer delivered by reply to a worker that went idle
afterwards can be repeated with `answer <question-id> --redeliver`; `--confirm-delivery` finishes a delivery that was
completed by hand.

Details of the Orca path:

- **Resume of a died ask.** `ask --resume <question-id>` without a message id re-issues the ask with the timeout, the
  retry key and the body stored in the state file of the worker (the timeout of the resume call when the file has none),
  so Orca accepts the retry and no second question is created. With a message id the timeout of the resume call is used.
- **Rows without an asking terminal.** An answer to an escalation row or to a free-text message cannot reach a terminal:
  Orca names no asker for it. `answer` records a final failed delivery with the reason `not deliverable: ...`, makes no
  terminal call and exits `3`; `--redeliver` of such a delivery is refused with the recorded reason, and `inbox
  --undelivered` does not list it. Act on the answer by hand.
- **Asker that is not known to be idle.** The reply is posted once. When the idle wait of the asker times out or is not
  satisfied, the delivery is recorded `pending` with `replied: true` and the Orca-named `asker`; the wake is sent later
  by `answer --redeliver`, which then sends the wake only (the reply is never posted twice) to the recorded asker. The
  wake counts as delivered only when the terminal result reports `send.accepted: true`. An answer to a worker that is
  still blocked in `ask` therefore shows `pending` until `--confirm-delivery`, or until `inbox --undelivered` lists it
  after 600 seconds. A delivery line without `replied` (written by an earlier version) keeps the earlier redelivery.
- **Questions of another intent.** `inbox` leaves a question body of another intent out of the log of the current
  intent and prints one warning naming the message id and the intent. The batch is acknowledged, so the message is not
  routed to the log of the other intent; follow it up by hand.
- **Back-off and bounds.** After a failed acknowledgement of a replayed batch, `inbox --wait` sleeps the poll interval
  (250 ms) before the next read, and warns once per call. `--timeout-ms` above 2147453647 (the timer range of Orca minus
  the margin of the call) exits `2` for `ask`, `ask --resume` and `inbox --wait` before any Orca call.
- **Notification command.** The `notify:` block is validated when `answer` or `inbox` (every mode) loads it; an invalid
  `notify.command` exits `5` naming the key. The autonomy commands of `aidlc-run` do not validate it at load (accepted
  limit).
- **Events commit.** The commit of `events.jsonl` runs under the event-log lock. When the intent names
  `git.topic_branch` and the work tree is on another branch, a log with uncommitted lines is not committed: the call
  fails with an `events-commit` error naming both branches, before anything is staged.

### 3.3 Event log

Each line of `events.jsonl` is a JSON object with `v: 1` and a `type`:

| Type | Written by | Content |
|------|------------|---------|
| `question` | `ask` | `id`, `intent`, `kind`, `bolt`, `stage`, `question`, `options`, `recommendation`, `asked_at`, `source.backend` |
| `shown` | `inbox` | The question was shown to the coordinator for the first time |
| `answered` | `answer` | `option`, `text`, `decided_by`, `level`, `rule`, `approver` |
| `delivery` | `answer` | `status`, `method`, `at`, `error` |
| `notified` | `inbox` | A notification of a pending human question was sent |
| `decision` | the decision commands of `aidlc-gate` | `bolt`, `kind`, `command`, `decided_by`, `level`, `rule`, `approver`, `at` |

The log is committed on the topic branch by `aidlc-run finish` and by `aidlc-git intent finish`. After a restart of the
coordinator, `inbox` reads the log again: questions that were not answered stay pending, and answers whose delivery is
not final are listed by `inbox --undelivered`. Lines that cannot be read are skipped and counted by the metric
`questions.skipped_lines`.

### 3.4 Notification of a pending answer

When `inbox` shows a question that needs the developer, it sends a notification: the `notify-send` program when it is on
`PATH`, otherwise the terminal bell. The `notify` block of `memory-bank/autonomy.yaml` changes this (section 6 of
[Configuration](configuration.md)). A question that stays pending is notified again after `repeat_after_s` seconds
(default 1800); at most 5 notifications and one summary line `N more pending` are sent per call, and a failed
notification never changes the exit code of `inbox`.

## 4. Autonomy levels

A decision is one of seven kinds:

| Kind | Meaning |
|------|---------|
| `checkpoint` | Approval of CP-A, CP-B or CP-C of a bolt |
| `disposition` | Settlement of a finding (fix pass, accept, defer); the raise of the round budget of a legacy snapshot |
| `procedural` | Lint, test-structure and consequent conflicts, gate resume and similar decisions without a change of scope |
| `push-mr` | Push of a branch, creation of a MR/PR and merge of an intent MR/PR |
| `spec-wrong` | A conflict that shows an error in the specification |
| `abort` | Stopping a bolt |
| `scope` | A change of the scope, the stories or the `owned_paths` of a bolt |

| Level | `checkpoint` | `disposition` | `procedural` | `push-mr` | `spec-wrong` | `abort` | `scope` |
|-------|--------------|---------------|--------------|-----------|--------------|---------|---------|
| `supervised` | human | human | human | human | human | human | human |
| `assisted` | human | human | coordinator | human | human | human | human |
| `autonomous` | coordinator | coordinator | coordinator | coordinator | human | human | human |

`spec-wrong`, `abort` and `scope` belong to the developer at every level (rule `always-human.<kind>`). `push-mr` belongs
to the developer below `autonomous` (`always-human`); at `autonomous` only the delivery of an intent is delegated:
`aidlc-git publish --intent <id> --confirm` and `aidlc-git pr merge --intent <id> --confirm` from the main session for an
allowed target (a branch that is not protected, or is `target_branch` of `memory-bank/git.yaml`; `main` is denied). Raw
`git push`, `gh pr create`, `gh pr merge`, `glab mr create`, `glab mr merge`, release, hotfix, role runs (a subagent
`agentId` or a worker `AIDLC_ROLE`), a non-static or repeated `--intent` and an unreadable intent, level or target stay
with the developer at every level. Run `aidlc-run decide-allowed --kind push-mr --intent <intent-id> --command
"<command line>"` to get the answer for a command line: it uses the same predicate as the hook and returns `allow` only
for those two commands at `autonomous` with an allowed target, otherwise `ask-human`; `--kind push-mr` without `--command`
stays `ask-human` at every level. For the other kinds the matrix is the answer of `aidlc-run decide-allowed --kind <kind>
--intent <intent-id>`: `allow` (the coordinator decides by the recommendation of the worker) or `ask-human` (the
developer decides), with the rule (`<level>.<kind>`). The same table is printed by `aidlc-run autonomy get`.

Exceptions that always go to the developer:

- A raise of the round budget of a bolt with a legacy snapshot (`aidlc-gate budget`, `resume --extra-round`) when no
  round is left and a load-bearing finding is open (rule `always-human.budget-exhausted-load-bearing`); such a raise is
  a coordinator decision only at `autonomous`. A bolt of the single review round refuses both commands.
- Any decision whose level cannot be read from a trusted source (rule `always-human.level-untrusted`): the level is read
  from the coordinator worktree, never from a file that a worker can change.

### 4.1 Where the level is set

| Where | Key | Command |
|-------|-----|---------|
| Project | `default_level` of `memory-bank/autonomy.yaml` (shipped value `assisted`; without the file `supervised`) | `aidlc-run autonomy set --project --level <level> --set-by <name>` |
| Intent | `autonomy:` in the front matter of `requirements.md`, chosen at the start of the intent | `aidlc-run autonomy set --intent <intent-id> --level <level> --set-by <name>` |

The level is asked in three places, each one only when the intent has no `autonomy:` key of its own:

| Place | When |
|-------|------|
| Intent creation | Step 0a of the `create-intent` skill, before the requirements are gathered |
| Activation of the inception agent | The intent is known (named by the developer or selected in the menu) and `aidlc-run autonomy get --intent <intent-id>` prints a source other than `intent`; asked before any artifact is created or changed |
| Activation of the construction agent | The same check on the intent of `--intent`, of the unit or of the bolt; asked before any bolt work or bolt selection |

The answer is one of `supervised`, `assisted`, `autonomous`, with the printed project level as the recommended option, and
is recorded with `aidlc-run autonomy set --intent <intent-id> --level <level> --set-by "<name>"`. This covers an intent
whose `requirements.md` was written by hand: it no longer runs at the project default without a question. The check is a
rule of the vendored agent definitions (patch `autonomy-check-on-activation`, see
[Vendoring](../aidlc/vendoring.md)), not a program check.

The level in effect is the intent value, else the project value, else `supervised`. `aidlc-run autonomy get --intent
<intent-id>` (or `--project`) prints the level, where it comes from (`intent`, `project` or `default`) and the table. Each `set` appends an entry to
`history` of the project file. Raising the level is a decision of the developer: run the command from the terminal
with the `!` prefix; the hook refuses a raise from a session. The recommended project level is `assisted`; a run that
should proceed without checkpoints sets `autonomous` for that intent only.

### 4.2 Decision record

Every decision command of `aidlc-gate` (`checkpoint`, `resume`, `abort`, `budget`, `finding accept`,
`conflict resolve`, `lock --upstream`, `fix-pass`) writes the fields `decided_by` (`human` or `coordinator`), `level`
(one of the levels or `unknown`) and `rule` (`human` for a human decision, else the rule of the table) into its record
and a `decision` line into `events.jsonl`. `--approved-by <name>` names the person on whose behalf the decision is
recorded. With the level `autonomous` the coordinator records a delegated decision with the rule `autonomous.<kind>`
after `decide-allowed` returned `allow`. A recommendation record also carries `reason` in the record and in the
`decision` line.

### 4.3 Single review round and recommendation records

Every verified bolt runs a single review round, at the end of the bolt, after the green gate. CP-A, CP-B, gate resumes
and procedural conflicts (`conflict resolve --as test-wrong|implementation-wrong`) are decided by the recommendation of
the worker and recorded with `--recommendation` instead of `--approved-by`, at every level and also by a worker
(`AIDLC_ROLE=worker`): the record carries `approved_by: recommendation`, `decided_by: coordinator`, the level, the rule
`single-review.recommendation` and the reason `review after bolt end`, and no question event is created. Spec-wrong
conflicts, scope changes and abort are raised to the developer at once; CP-C is the question of the bolt with the full
summary, including the recommendation records, and settles every finding (accepted, deferred, or the fix pass
`aidlc-gate fix-pass` for a confirmed `high`/`critical` security finding or a load-bearing `ac-not-met` finding). See
[Verified construction loop](../verification/loop.md), section 12.

## 5. Workers and the human-only guard

The runner marks every worker process with `AIDLC_ROLE` (a worker role), `AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT` and
`AIDLC_BACKEND` (`orca` or `subagent`); a subagent carries its own `agent_id` in the hook input. For a marked caller:

- `aidlc-gate` refuses the human-only commands listed in section 4.2 (exit `3`), except the recommendation records of
  section 4.3; the refusal is made by the program that performs the action, so it does not depend on the text of a
  command line.
- `aidlc-run` refuses `answer`, `inbox`, `autonomy set` and `finish` (exit `3`; `finish` is refused before anything is
  read or written, and is no longer on the allow list of the worker profile); `start`, `cleanup` and the other
  scheduling commands are denied by the permission profile.
- `aidlc-hook pre-tool-use` denies the same commands in subagents as defense in depth.
- `aidlc-git` refuses `publish --confirm` (intent, release, hotfix) and `pr merge --confirm` with exit `3` under a worker
  role (`AIDLC_ROLE` non-empty and not `coordinator`) before any git or `pr_tool` call and before any file write; the dry
  runs without `--confirm` stay available.

The read-only rule of the worker and the decision guard cover these forms, in addition to the plain command line:

- a `sed -n` script in which a label or branch command (`:`, `b`, `t`, `T`) is followed by `;` and a writing or executing
  command (the label ends at the semicolon); `a`, `i`, `c` take the rest of the line;
- a redirect target that starts with a quoted or escaped `~`, and `~//x` (resolved under the home directory like the shell
  does);
- a worker-marked Bash call without `cwd`, checked against the directory of the hook process instead of being skipped;
- `xargs` long options with a separate value, `coproc`, `trap` command strings, `ssh` words and nested command strings;
  the arguments of a nested gate invocation are read without quote marks, fail closed: `bash -c "aidlc-gate escalate
  --reason '[x]'"` is denied for a worker when the arguments hold `$`, a backtick, brackets or braces;
- a worker shell that reads its script from input, denied even when the line names no tool;
- a parenthesized group glued to a word (a zsh glob), denied for a worker and classified `unreadable` by the decision
  guard;
- the coordinator work tree of a bolt worktree is taken from the trusted topic resolution, not from `requirements.md` of
  the worker-writable tree;
- a budget raise of a bolt without `verification/state.json` is a human decision (rule `always-human.bolt-state-missing`).

Accepted limit: a script that clears `AIDLC_ROLE` before it runs a gate command is not seen by the hook; the refusal of
the gate program under `AIDLC_ROLE=worker` blocks the effect (gate commands started by `xargs`, a `bash` coproc or EXIT
trap, a pipe into `sh` or a zsh glob path are refused there). A process that clears `AIDLC_ROLE` before `aidlc-git` is
also outside the worker-role refusal, and the main session and the developer share one process identity, so the
delegation limits of `push-mr` (main session, level `autonomous`, allowed target) are enforced by the hook only.

A worker therefore records nothing on behalf of the developer: it raises the question, ends its turn or waits, and the
coordinator runs the decision command in the bolt worktree after the answer.

## 6. Example

A worker of the bolt `indexer-core-chunking-87d7fac1` reaches CP-B; its recommendation is `approve`. At every level it
is recorded without a question: `aidlc-gate checkpoint --bolt indexer-core-chunking-87d7fac1 --name tests
--recommendation` sets phase `implementing`, and the decision line carries `approver: recommendation`,
`decided_by: coordinator`, `rule: single-review.recommendation` and `reason: review after bolt end`. At CP-C the
worker runs `aidlc-run ask --kind checkpoint ...` with the options `approve` and `need changes` and the recommendation
`approve`. The coordinator, at the level `assisted`, sees `needs human (assisted.checkpoint)` in `inbox`, shows the
summary to the developer, and records the answer with `aidlc-run answer <question-id> --option approve --approved-by
"<name>"`; then it runs `aidlc-gate checkpoint --bolt indexer-core-chunking-87d7fac1 --name report --approved-by
"<name>"` in the bolt worktree.

## 7. Operational notes

- Run `aidlc-run inbox` before any `start` after a restart.
- A question without a kind is classified as human; hook escalations imported by `inbox` appear this way.
- The level is read at every call; changing the file takes effect immediately.
- An invalid `autonomy.yaml` exits `5` with the file and the key.

## 8. Troubleshooting

| Symptom | Cause | Action |
|---------|-------|--------|
| `ask` exits `3` with a message id | The answer did not arrive within the timeout | `ask --resume <question-id>` |
| `inbox --undelivered` lists a question | The reply reached a worker that went idle, or the delivery failed | `answer <question-id> --redeliver` |
| `decide-allowed` returns `always-human.level-untrusted` | The gate state of the bolt cannot be read or validated | Check `verification/state.json` of the bolt; decide as the developer |
| A worker is refused `answer`, `autonomy set` or `finish` | Human-only guard | Raise the question to the coordinator; the coordinator runs `finish` |
| `publish --confirm` or `pr merge --confirm` exits `3` under a worker | `AIDLC_ROLE` marks a worker role; the tool refuses `--confirm` before any call | Run the delivery from the main session or the developer terminal with `!`; the dry run stays available |
| `answer` exits `3` with `not deliverable: ...` | The answer is for an escalation row or a free-text message; Orca names no asking terminal | Act on the answer by hand |
| `inbox` warns about a question of another intent | An Orca message for another intent reached this mailbox | Route it by hand; it is not added to this log |
| `--timeout-ms` exits `2` | The value is above 2147453647 | Use a smaller value |
| `events-commit` error naming two branches | The work tree is not on `git.topic_branch` | Check out the topic branch and repeat |

## 9. Related documents

- [Parallel bolt execution](guide.md)
- [Configuration](configuration.md)
- [Verified construction loop](../verification/loop.md)
- [Git workflow](../git/workflow.md)
- [Process metrics](../metrics/guide.md)
