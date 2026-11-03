---
stage: plan
bolt: human-interface-question-path-93c27685
created: 2026-11-03T02:30:00Z
---

# Plan - human-interface

## Objective

Fix resume, delivery and log hygiene of the Orca question path (FR-4 of intent `parallelisation-followups-93c27685`):
a died ask is resumed with the stored timeout and retry key; answers to escalation rows and free-text messages reach the
worker terminal or end in a recorded not-deliverable state without repeated replies; questions of one intent only, events
committed under the log lock and a branch check, back-off on replayed batches, a bounded `--timeout-ms`, `notify.command`
validated at load. Stories: `ask-resume-and-delivery`, `question-log-hygiene`. The eight listed findings of
`human-interface-questions-44ef99e2` end in `fixed`, `already closed` or `accepted` (settlement table in the
implementation notes).

## Criteria

### ask-resume-and-delivery

- `ask-resume-and-delivery#AC-1`: **Given** a died Orca ask, **When** it is resumed, **Then** it is re-issued with the stored timeout and accepted by Orca with the stored retry key (reply shape recorded in the fake)
- `ask-resume-and-delivery#AC-2`: **Given** an answer to an escalation row or a free-text message, **When** it is delivered, **Then** it reaches the worker terminal or is reported as not deliverable with the reason; `--redeliver` does not repeat replies
- `ask-resume-and-delivery#AC-3`: **Given** an idle asker, **When** the reply is sent, **Then** it is not recorded as delivered
- Edge cases: `none`

### question-log-hygiene

- `question-log-hygiene#AC-1`: **Given** questions of another intent, **When** imported, **Then** they are not added to the current log
- `question-log-hygiene#AC-2`: **Given** an events commit, **When** it runs, **Then** it holds the lock and checks the branch
- `question-log-hygiene#AC-3`: **Given** a replayed batch, **When** it repeats, **Then** back-off applies; `--timeout-ms` beyond the timer range is refused; `notify.command` is validated at load, not only in `inbox`
- `question-log-hygiene#AC-4`: **Given** the FR-4 findings, **When** the unit is settled, **Then** every listed finding id ends in exactly one of `fixed` (a repro test that failed before passes after), `already closed` (the closing test is named) or `accepted` (documented limit with rationale), recorded in the implementation notes of the owning bolt
- Edge cases: `none`

## Interpretation and design decisions

Triage against the code of the topic branch (HEAD `1317ce0b`). No listed finding is closed by an earlier bolt: the code
paths named by the findings are unchanged (`bridge-orca.ts`, `orca-import.ts`, `commit-events.ts`, `commands.ts`,
`inbox.ts`, `answer.ts`).

| Finding | Story criterion | Planned disposition | Design |
|---------|-----------------|---------------------|--------|
| f-29f74920f98b | AC-1 | fixed | `WorkerState` stores `timeout_ms`; a resume of a state without message id re-issues `sendingAsk(key, question, stored timeout)`; the timeout of the resume call applies only to `--resume <message_id>`; a state file without `timeout_ms` (written before this change) falls back to the timeout of the resume call |
| f-40e50d42c178 | AC-2 | fixed | A reply result without `question` (plain message row: escalation, free text) records a final delivery `failed` with `final: true`, `replied: true` and the reason "not deliverable: Orca names no asking terminal for a plain message row"; `answer` prints it and exits 3; `--redeliver` refuses with the recorded reason and posts no reply; `inbox --undelivered` does not list a final delivery. No unauthenticated terminal is woken (the sender of a row stays a claim) |
| f-f689a887a0ae | AC-3 | fixed | The idle wait is classified: `satisfied` -> wake (`reply+wake`, delivered only after the wake is accepted); wait timeout -> the worker is not known to be blocked in ask, status `pending`, method `reply`, `replied: true`, `asker: <Orca-named handle>`; `--redeliver` of a delivery with `replied: true` sends the wake only (no second reply); `--confirm-delivery` finishes a pending delivery. Cost, accepted: an answer to a worker blocked in ask shows `pending` until `--confirm-delivery` or until `inbox --undelivered` lists it after 600 s |
| f-5229fae8367a | question-log-hygiene#AC-3 | fixed | `OrcaBatch.isAcked`; a failed ack makes `Mailbox.read` report the read as not usable for the wait loop, so `waitForNew` sleeps its poll interval; one warning per `inbox` call |
| f-d164e6b735a8 | question-log-hygiene#AC-3 | fixed | `timeoutOf` refuses a value above `2147453647` (2147483647 - 30000) with exit 2 naming the bound, for `ask`, `ask --resume` and `inbox --wait` |
| f-1449ca37aaf1 | question-log-hygiene#AC-1 | fixed | A body with schema `aidlc-question/v1` whose `intent` names another intent is not imported (no question line, no `seen` entry) and is reported with one warning naming the message id and the other intent. Documented limit: the batch is acknowledged, so the message is not routed to the log of the other intent |
| f-0ec3a11e7d08 | question-log-hygiene#AC-2 | fixed | `commitCoordinatorEvents` runs status, add and commit inside `withEventLock(root, intent)` and, when `requirements.md` of the intent names `git.topic_branch`, refuses with a `CommitEventsError` naming both branches when the checked-out branch differs; without `git.topic_branch` the branch is not checked (legacy intents) |
| f-edecbaeb2f26 | question-log-hygiene#AC-3 | fixed (answer, inbox) / accepted (autonomy commands) | `readNotifySettings` runs at load in `answer` (all modes) and in `inbox` (all modes, including `--undelivered` and `--import-result`), exit 5 naming `notify.command`. The autonomy commands (`src/autonomy`) are outside `owned_paths`; accepted as a documented limit, follow-up for the owner of `src/autonomy` |

New optional fields of the `delivery` line (`types.ts`, `log.ts`): `replied` (boolean), `asker` (string, handle named by Orca),
`final` (boolean). Absent fields mean the earlier behaviour: a `delivered` + `reply` line without `asker` keeps the earlier
redelivery (reply repeated, worker woken when idle).

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); changes are limited to `owned_paths`:
  `integrations/specsmd/src/run/questions/**`
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`,
  `integrations/specsmd/**/test-helpers.*`, `integrations/specsmd/test/**`, `integrations/specsmd/vitest.config.*`); new
  tests and fixtures live in `integrations/specsmd/src/run/questions/*.test.ts` and
  `integrations/specsmd/testdata/human-interface-question-path-93c27685/**`
- `stub_files`: `[]`. All changes are behaviour changes of existing exported functions; tests drive the commands through
  `runQuestionsCommand` and the fake Orca, so no new symbol is needed to compile them
- Public interfaces touched: `aidlc-run ask` (`--timeout-ms`, `--resume`), `aidlc-run inbox` (`--wait`, `--undelivered`),
  `aidlc-run answer` (`--redeliver`, `--confirm-delivery`), `commitCoordinatorEvents(root, intent)` (new refusal),
  `DeliveryEvent` line format (optional `replied`, `asker`, `final`), `OrcaBatch` (`isAcked`), `WorkerState` file
  (`timeout_ms`)

New fixture: `integrations/specsmd/testdata/human-interface-question-path-93c27685/fake-orca-replay.mjs` - the behaviour of
`fake-orca.mjs` plus the mutation receipt of Orca 1.4.230: the first `orchestration ask --retry-request <uuid>` stores the
sha256 of the canonical call parameters (`--question`, `--timeout-ms`); a replay under the same key with equal parameters is
answered by the scenario rule, a replay with different parameters is rejected with exit 1 and
`{"ok":false,"error":{"code":"request_mismatch","message":"Mutation request <uuid> was already used with different input."}}`.
Existing tests whose locked expectation changes by design (busy asker recorded as `delivered`/`reply`; `--redeliver` repeats
the reply) are amended by the test author and listed in `vc-02-test-plan.md` under "Amended tests".

## Planned Traceability

New test files: `integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts` (A) and
`integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts` (B).

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `ask-resume-and-delivery#AC-1` | A :: re-issues a died ask with the stored timeout and retry key and the replay-checking Orca accepts it | resume with another `--timeout-ms` |
| `ask-resume-and-delivery#AC-1` | A :: waits on a known message id with the timeout of the resume call | boundary of the rule |
| `ask-resume-and-delivery#AC-1` | A :: re-issues a died ask of a state file without a stored timeout with the timeout of the resume call | legacy state |
| `ask-resume-and-delivery#AC-1` | A :: the replay-checking Orca rejects a replay with another timeout as request_mismatch | fixture contract |
| `ask-resume-and-delivery#AC-2` | A :: reports an answer to an escalation row as not deliverable with the reason and exit 3 | reply result without question |
| `ask-resume-and-delivery#AC-2` | A :: reports an answer to a free-text message row as not deliverable and sends no terminal call | |
| `ask-resume-and-delivery#AC-2` | A :: does not post a second reply on --redeliver of a not deliverable answer | counts `orchestration reply` calls |
| `ask-resume-and-delivery#AC-2` | A :: lists no final not deliverable answer in inbox --undelivered | |
| `ask-resume-and-delivery#AC-2` | A :: --redeliver of a pending reply with a recorded asker sends the wake only | one reply in total |
| `ask-resume-and-delivery#AC-2` | A :: wakes an idle asker named by Orca and records reply+wake as delivered | regression of the working path |
| `ask-resume-and-delivery#AC-3` | A :: records pending and not delivered when the idle wait of the asker times out | |
| `ask-resume-and-delivery#AC-3` | A :: records failed and not delivered when the asker is idle and the wake is rejected | |
| `question-log-hygiene#AC-1` | B :: does not add a question body of another intent to the current log | |
| `question-log-hygiene#AC-1` | B :: warns once naming the message id and the other intent | |
| `question-log-hygiene#AC-1` | B :: imports a question body of the current intent | regression |
| `question-log-hygiene#AC-1` | B :: imports a malformed body of the current intent as free text | regression |
| `question-log-hygiene#AC-2` | B :: waits for the event lock before it stages and commits | holds the lock in the test |
| `question-log-hygiene#AC-2` | B :: refuses to commit on a branch other than git.topic_branch and creates no commit | names both branches |
| `question-log-hygiene#AC-2` | B :: commits on the branch named by git.topic_branch | |
| `question-log-hygiene#AC-2` | B :: commits on the current branch when requirements.md names no git.topic_branch | legacy intent |
| `question-log-hygiene#AC-3` | B :: backs off after a failed ack of a replayed batch during inbox --wait | bounded `check` calls |
| `question-log-hygiene#AC-3` | B :: warns once about a failed ack in one inbox call | |
| `question-log-hygiene#AC-3` | B :: refuses --timeout-ms above 2147453647 for ask, ask --resume and inbox --wait with exit 2 | |
| `question-log-hygiene#AC-3` | B :: accepts --timeout-ms 2147453647 | boundary |
| `question-log-hygiene#AC-3` | B :: answer exits 5 naming notify.command when the notify block is invalid | |
| `question-log-hygiene#AC-3` | B :: inbox --undelivered exits 5 naming notify.command when the notify block is invalid | |
| `question-log-hygiene#AC-4` | manual | The settlement is the table in `vc-03-implementation-notes.md`, which does not exist at test time; the functional verifier checks at CP-C that each of the eight ids appears with exactly one state and the closing test name |

## Properties

- `question-log-hygiene#AC-3`: For any `--timeout-ms` value `v` with `v > 2147453647`, `ask`, `ask --resume` and `inbox --wait` SHALL exit 2 before any Orca call; for any `1 <= v <= 2147453647` they SHALL pass `v` to Orca unchanged (covered by example tests at the boundary and one large value, not by a generator: the domain is one integer interval).
- `ask-resume-and-delivery#AC-2`: For any number `n >= 1` of `--redeliver` calls after a delivery with `replied: true`, the number of `orchestration reply` calls SHALL stay 1 (covered with `n = 2`).

## Security Surface

- Entry points: `--timeout-ms`, `--resume <q-id>` and `--intent` of `aidlc-run ask|inbox|answer`; Orca messages read by
  `inbox` (`question`, `escalation` bodies written by workers); `notify:` block of `memory-bank/autonomy.yaml`.
- Trust boundaries: worker-written message bodies (`intent`, `terminal`, `from_handle`) cross into the coordinator log; the
  worker state file in the bolt work tree is read by `ask --resume`; Orca reply results (the only source of a wake target).
- Sinks: `events.jsonl` appends (under the event lock); `git add` / `git commit` in the coordinator work tree; `terminal send`
  to the asker named by Orca; `orchestration reply`; notification program started without a shell.
- Rules kept: a wake target comes only from the Orca reply result or from the `asker` stored from an earlier Orca reply, never
  from a body or `from_handle`; a stored `asker` is validated as a handle form before use.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default, kept)
- Justification: two stories, 3 + 4 criteria (the last one documentation only), changes in six files of one directory, no new
  external dependency; the default single fix pass fits.

## Loop Overrides

none

## Prior Decisions

none (`memory-bank/standards/decision-index.md` does not exist).
