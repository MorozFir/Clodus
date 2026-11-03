---
stage: test
bolt: human-interface-question-path-93c27685
created: 2026-11-03T05:30:00Z
---

# Test Plan - human-interface (question path)

## Summary

Two test files were added (30 tests), one fixture was added and three existing tests were amended to the new behaviour
of the plan design. 21 planned tests are listed in the traceability block (18 new, 3 amended); all of them fail against
the current code on assertions only (no build, import, panic or timeout failure). Three of them carry the plan's
properties as example tests (no generator; the plan states the domains are one integer interval and n = 2). The other
tests of the changed files pass. No stub files are needed (`stub_files: []`): every test drives the behaviour through
`runQuestionsCommand`, `commitCoordinatorEvents`, `withEventLock` and the fake Orca binaries.

Regression and fixture tests, not planned (they pass before the change and stay as guards of the plan's boundaries;
each planned repro that has a natural control checks it first):

- `question-path-resume-delivery.test.ts`: `resume of a died Orca ask > ask-resume-and-delivery AC-1 regression: waits
  on a known message id with the timeout of the resume call`; `... > ask-resume-and-delivery AC-1 regression: re-issues
  a died ask of a state file without a stored timeout with the timeout of the resume call` (legacy state file without
  `timeout_ms`); `... > fixture contract: the replay-checking Orca rejects a replay with another timeout as
  request_mismatch`; `delivery to the asker named by Orca > ask-resume-and-delivery AC-2 regression: wakes an idle asker
  named by Orca and records reply+wake as delivered`.
- `question-path-log-hygiene.test.ts`: `import of Orca questions of one intent > question-log-hygiene AC-1 regression:
  imports a question body of the current intent`; `... > question-log-hygiene AC-1 regression: imports a malformed body
  of the current intent as free text`; `events commit under the log lock and the branch check > question-log-hygiene
  AC-2 regression: commits on the branch named by git.topic_branch`; `... > question-log-hygiene AC-2 regression:
  commits on the current branch when requirements.md names no git.topic_branch`; `back-off and bounds of the Orca
  question path > question-log-hygiene AC-3 regression: accepts --timeout-ms 2147453647`.

Amended tests (expectation changed by design, f-f689a887a0ae: a reply to an asker that is not known to be idle is
`pending`, not `delivered`):

- `orca-bridge.test.ts` `coordinator delivery through Orca > only replies to a worker still blocked in ask and records
  method reply`: printed `delivered: false`, `status: pending`; the delivery line is `pending` / `reply` with
  `replied: true`, `asker: term_worker-1` (`toEqual` of the exact line replaced by `objectContaining`, so the new
  optional fields are allowed).
- `orca-bridge.test.ts` `coordinator delivery through Orca > records the answer and a failed delivery when Orca is not
  running, and redelivers later`: the redelivery to a worker blocked in ask records `pending` / `reply` with
  `replied: true` and the asker (exit 0 kept).
- `answer.test.ts` `redelivery > lists an answered question with a failed delivery and redelivers the recorded answer
  without a new answered line`: the second delivery line is `pending` / `reply` with `replied: true` (exit 0 and the
  empty `--undelivered` list right after are kept: a pending delivery is listed only after 600 s).

Tests that keep passing under the design and were checked, not changed: `questions-findings-r1.test.ts` (wake target
and failed delivery without an asker, legacy `delivered` / `reply` redelivery that repeats the reply,
acknowledgement failure without `--wait`), `questions-findings-r2.test.ts` (UUID retry key, reply without asker).

Conventions the tests fix for the implementation:

- Not deliverable (f-40e50d42c178): for a reply result without `question`, `answer` exits 3 and prints
  `{delivered: false, status: "failed", error: <reason>}`; the delivery line is `failed` / `reply` with
  `error: "not deliverable: Orca names no asking terminal for a plain message row"` (exact text), `final: true`,
  `replied: true`; no `terminal` call at all; `--redeliver` exits 3 with `not deliverable` in stderr, posts no reply and
  appends no delivery line; `inbox --undelivered` does not list it.
- Pending (f-f689a887a0ae): an idle wait that times out gives exit 0, printed `delivered: false`, `status: "pending"`,
  `method: "reply"`, delivery line with `replied: true` and `asker` = the `asker_handle` of the reply result. The first
  `--redeliver` sends only `terminal send` to the stored asker (no `orchestration reply`) and records `delivered` /
  `reply+wake`; a second `--redeliver` exits 3. `--confirm-delivery` finishes a pending reply as `delivered` / `reply`.
  A wake whose `terminal send` result has `send.accepted: false` is `failed` / `reply+wake`, printed
  `delivered: false`, exit 1.
- Resume (f-29f74920f98b): the state file stores `timeout_ms` (number); a resume without a message id re-issues the ask
  with the stored body, key and `--timeout-ms`; with a message id the resume call's timeout applies; a state file
  without `timeout_ms` uses the resume call's timeout.
- Other intent (f-1449ca37aaf1): no line of `events.jsonl` mentions the message id; exactly one stderr line contains the
  message id, and it also names the other intent; the batch is still acknowledged.
- Events commit (f-0ec3a11e7d08): `commitCoordinatorEvents` waits for the lock of `withEventLock(root, intent)` (the test
  holds it for 800 ms, so the wait limit must be longer; `LOG_LOCK_TIMEOUT_MS` 5 s fits) and commits the lines appended
  while it waited; on a branch other than `git.topic_branch` it rejects with `CommitEventsError` whose message names both
  branches, and the log stays uncommitted.
- Back-off (f-5229fae8367a): the fake Orca of the two back-off tests is a plain shell script (no Node.js start per call;
  `check` prints a replayed batch of an already imported question, `check --ack` fails with `ack refused`), so a read
  and its acknowledgement cost a few milliseconds. One `inbox --wait --timeout-ms 3000` may issue at most
  `3000 / 250 + 1` = 13 `check --wait` reads, which holds when every read with a failed acknowledgement is followed by
  the 250 ms poll interval; the current code issues about 220 (it would need more than 250 ms per read to pass). One
  `inbox` call prints one stderr line containing `--ack`.
- Red-gate classification: no planned assertion puts raw stderr into its message where the current code can print
  "timed out" (the gate classifies such output as a timeout); the timeout-bound test asserts the exit code and
  `stderr.includes("2147453647")` with fixed labels.
- Timeout bound (f-d164e6b735a8): values `2147453648`, `2147483647`, `2147483648`, `9999999999` exit 2 for `ask`,
  `ask --resume` and `inbox --wait`, with `2147453647` in stderr, no Orca call and the log unchanged; `2147453647` itself
  is passed to Orca unchanged.
- Notify (f-edecbaeb2f26): an invalid `notify.command` exits 5 naming `notify.command` for `answer`,
  `answer --redeliver`, `answer --confirm-delivery`, `inbox --undelivered` and `inbox --import-result`, with the log
  unchanged.

Notes for the implementation and the reviewers:

- `commitCoordinatorEvents` is also called by `src/run/integration.ts` and `src/git/commands/finish.ts` (outside the
  owned paths); their tests (`integration.test.ts`, `integration-fixes.test.ts`, git `finish` tests) must still pass with
  the branch check at the green gate.
- `test-helpers.ts` (question tests) gains the additive helper `makeReplayOrca` for the replay fixture.
- The current code under `--timeout-ms 2147453648` makes Node.js print a `TimeoutOverflowWarning` during the red run
  (the overflowed timer fires after 1 ms); this is the defect of f-d164e6b735a8, not a test problem.
- Not run here: typecheck, eslint and prettier (outside the worker permission profile; long code lines were wrapped by
  hand in prettier style). They run with the green gate.

## Tests

- `integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts` (new) - a died ask is re-issued with
  the stored timeout, retry key and body, and the replay-checking Orca accepts it (ask-resume-and-delivery#AC-1); answers
  to an escalation row and a free-text row are recorded as final not deliverable with the reason and exit 3, without a
  terminal call, `--redeliver` posts no second reply, `inbox --undelivered` does not list them, and `--redeliver` of a
  pending reply with a stored asker sends the wake only (ask-resume-and-delivery#AC-2); an idle wait that times out
  records `pending` and not delivered, listed after 600 s and confirmed by `--confirm-delivery`, and a rejected wake of an
  idle asker records `failed` (ask-resume-and-delivery#AC-3)
- `integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts` (new) - a question body of another intent
  is not imported and is warned about once with the message id and the intent (question-log-hygiene#AC-1); the events
  commit waits for the event lock and refuses a branch other than `git.topic_branch` (question-log-hygiene#AC-2); back-off
  and one warning after a failed acknowledgement of a replayed batch, `--timeout-ms` above 2147453647 refused with exit 2,
  `notify.command` validated at load in `answer` and in `inbox --undelivered` / `--import-result`
  (question-log-hygiene#AC-3)
- `integrations/specsmd/src/run/questions/orca-bridge.test.ts` (amended) - busy asker recorded `pending` with
  `replied` and `asker` (ask-resume-and-delivery#AC-3)
- `integrations/specsmd/src/run/questions/answer.test.ts` (amended) - redelivery to a busy asker recorded `pending`
  (ask-resume-and-delivery#AC-3)
- `integrations/specsmd/testdata/human-interface-question-path-93c27685/fake-orca-replay.mjs` (new fixture) - the
  behaviour of `fake-orca.mjs` plus the mutation receipt of Orca 1.4.230 (`request_mismatch` for a replay of
  `orchestration ask --retry-request <uuid>` with another `--question` or `--timeout-ms`)

## Stubs

- none: no interface is missing; the new behaviour is reached through existing exports, so a missing behaviour fails on
  an assertion.

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason. `criteria` stays a flat map keyed by criterion reference however
many criteria the bolt has; it is not split or paginated. Write `properties: []` when there are no property tests and
`extensions: {}` until the verify loop adds entries.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "ask-resume-and-delivery#AC-1":
    tests:
      - "integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts::resume of a died Orca ask > ask-resume-and-delivery#AC-1 re-issues a died ask with the stored timeout and retry key and the replay-checking Orca accepts it"
  "ask-resume-and-delivery#AC-2":
    tests:
      - "integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts::delivery of an answer to a plain Orca message row > ask-resume-and-delivery#AC-2 reports an answer to an escalation row as not deliverable with the reason and exit 3"
      - "integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts::delivery of an answer to a plain Orca message row > ask-resume-and-delivery#AC-2 reports an answer to a free-text message row as not deliverable and sends no terminal call"
      - "integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts::delivery of an answer to a plain Orca message row > ask-resume-and-delivery#AC-2 does not post a second reply on --redeliver of a not deliverable answer"
      - "integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts::delivery of an answer to a plain Orca message row > ask-resume-and-delivery#AC-2 lists no final not deliverable answer in inbox --undelivered"
      - "integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts::delivery to the asker named by Orca > ask-resume-and-delivery#AC-2 --redeliver of a pending reply with a recorded asker sends the wake only"
  "ask-resume-and-delivery#AC-3":
    tests:
      - "integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts::delivery to the asker named by Orca > ask-resume-and-delivery#AC-3 records pending and not delivered when the idle wait of the asker times out"
      - "integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts::delivery to the asker named by Orca > ask-resume-and-delivery#AC-3 records failed and not delivered when the asker is idle and the wake is rejected"
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator delivery through Orca > only replies to a worker still blocked in ask and records method reply"
      - "integrations/specsmd/src/run/questions/orca-bridge.test.ts::coordinator delivery through Orca > records the answer and a failed delivery when Orca is not running, and redelivers later"
      - "integrations/specsmd/src/run/questions/answer.test.ts::redelivery > lists an answered question with a failed delivery and redelivers the recorded answer without a new answered line"
  "question-log-hygiene#AC-1":
    tests:
      - "integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts::import of Orca questions of one intent > question-log-hygiene#AC-1 does not add a question body of another intent to the current log"
      - "integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts::import of Orca questions of one intent > question-log-hygiene#AC-1 warns once naming the message id and the other intent"
  "question-log-hygiene#AC-2":
    tests:
      - "integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts::events commit under the log lock and the branch check > question-log-hygiene#AC-2 waits for the event lock before it stages and commits"
      - "integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts::events commit under the log lock and the branch check > question-log-hygiene#AC-2 refuses to commit on a branch other than git.topic_branch and creates no commit"
  "question-log-hygiene#AC-3":
    tests:
      - "integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts::back-off and bounds of the Orca question path > question-log-hygiene#AC-3 backs off after a failed ack of a replayed batch during inbox --wait"
      - "integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts::back-off and bounds of the Orca question path > question-log-hygiene#AC-3 warns once about a failed ack in one inbox call"
      - "integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts::back-off and bounds of the Orca question path > question-log-hygiene#AC-3 refuses --timeout-ms above 2147453647 for ask, ask --resume and inbox --wait with exit 2"
      - "integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts::notify.command validated at load > question-log-hygiene#AC-3 answer exits 5 naming notify.command when the notify block is invalid"
      - "integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts::notify.command validated at load > question-log-hygiene#AC-3 inbox --undelivered exits 5 naming notify.command when the notify block is invalid"
      - "integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts::notify.command validated at load > question-log-hygiene#AC-3 inbox --import-result exits 5 naming notify.command when the notify block is invalid"
  "question-log-hygiene#AC-4":
    manual: "Settlement of the eight FR-4 findings is a record, not behaviour: vc-03-implementation-notes.md (written after the tests) must list each of f-29f74920f98b, f-40e50d42c178, f-f689a887a0ae, f-5229fae8367a, f-d164e6b735a8, f-1449ca37aaf1, f-0ec3a11e7d08, f-edecbaeb2f26 with exactly one of fixed (the repro test of this plan that failed at red and passes at green), already closed (closing test named) or accepted (documented limit with rationale; f-edecbaeb2f26 is fixed for answer and inbox and accepted for the autonomy commands outside owned_paths). Checked by the functional verifier at CP-C against the settlement table of vc-01-plan.md."
properties:
  - { ref: "ask-resume-and-delivery#AC-2", test: "integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts::delivery of an answer to a plain Orca message row > ask-resume-and-delivery#AC-2 does not post a second reply on --redeliver of a not deliverable answer" }
  - { ref: "ask-resume-and-delivery#AC-2", test: "integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts::delivery to the asker named by Orca > ask-resume-and-delivery#AC-2 --redeliver of a pending reply with a recorded asker sends the wake only" }
  - { ref: "question-log-hygiene#AC-3", test: "integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts::back-off and bounds of the Orca question path > question-log-hygiene#AC-3 refuses --timeout-ms above 2147453647 for ask, ask --resume and inbox --wait with exit 2" }
extensions: {}
```

## Properties

- `ask-resume-and-delivery#AC-2`: for any number n >= 1 of `--redeliver` calls after a delivery with `replied: true`,
  the number of `orchestration reply` calls stays 1 -
  `integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts::delivery of an answer to a plain Orca message row > ask-resume-and-delivery#AC-2 does not post a second reply on --redeliver of a not deliverable answer`
  and
  `integrations/specsmd/src/run/questions/question-path-resume-delivery.test.ts::delivery to the asker named by Orca > ask-resume-and-delivery#AC-2 --redeliver of a pending reply with a recorded asker sends the wake only`;
  generator: none, example n = 2 as stated in the plan (final not deliverable delivery, and pending reply then wake).
- `question-log-hygiene#AC-3`: for any `--timeout-ms` value v > 2147453647, `ask`, `ask --resume` and `inbox --wait` exit
  2 before any Orca call; for 1 <= v <= 2147453647 v reaches Orca unchanged -
  `integrations/specsmd/src/run/questions/question-path-log-hygiene.test.ts::back-off and bounds of the Orca question path > question-log-hygiene#AC-3 refuses --timeout-ms above 2147453647 for ask, ask --resume and inbox --wait with exit 2`;
  generator: none, examples 2147453648, 2147483647, 2147483648, 9999999999 for each command and the bound 2147453647 as
  the control (also the unplanned regression test `... AC-3 regression: accepts --timeout-ms 2147453647`).

## Manual Criteria

- `question-log-hygiene#AC-4`: the settlement of the eight listed finding ids is a table in
  `vc-03-implementation-notes.md`, which does not exist at test time; checked at CP-C by the functional verifier: each id
  appears with exactly one state (fixed with the repro test of this plan, already closed with the closing test, accepted
  with the rationale).

## Extensions

Tests added in the verify loop, one entry per load-bearing finding. Record the same links in the `extensions` map of
the traceability block with the lock epoch that included them.

- none yet.
