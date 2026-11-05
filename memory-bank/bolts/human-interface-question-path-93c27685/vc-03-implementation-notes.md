---
stage: implement
bolt: human-interface-question-path-93c27685
created: 2026-11-03T07:00:00Z
---

# Implementation Notes - human-interface (question path)

## Summary

The Orca question path now resumes a died ask with the stored timeout, retry key and body; records answers to plain
message rows as a final not-deliverable failure without any terminal call; records a reply to an asker that is not known
to be idle as `pending` with `replied` and the Orca-named `asker`, so `--redeliver` sends the wake only. The coordinator
import skips question bodies of another intent with one warning, the events commit runs under the event log lock with a
`git.topic_branch` check, `inbox --wait` backs off after a failed acknowledgement, `--timeout-ms` is bounded by
2147453647 and the `notify:` block is validated at load in `answer` and `inbox`. All 21 planned tests of
`vc-02-test-plan.md` pass, together with the other tests of the changed files.

## Files Changed

- [x] `integrations/specsmd/src/run/questions/types.ts` - `DeliveryEvent` gains the optional fields `replied` (boolean), `asker` (string) and `final` (boolean).
- [x] `integrations/specsmd/src/run/questions/log.ts` - the delivery line reader keeps `replied`, `asker` and `final` when they have their own type and drops them otherwise.
- [x] `integrations/specsmd/src/run/questions/bridge-orca.ts` - `MAX_TIMEOUT_MS` (2147483647 minus the 30 s Orca call margin = 2147453647); the worker state file stores `timeout_ms`; a resume without a message id re-issues the ask with the stored timeout (the timeout of the resume call when the state file has none) and stores the timeout it sent; a resume with a message id uses the timeout of the resume call. Delivery: a reply result without `question` is a final failed `reply` delivery with the reason `not deliverable: Orca names no asking terminal for a plain message row`, `replied: true`, `final: true`; the new exported `wakeAsker` classifies the idle wait (satisfied: wake; timeout or not satisfied: `pending` / `reply`; other wait error: wake attempt, which reports the terminal error) and records `reply+wake` as delivered only when the `terminal send` result reports `send.accepted: true`; every outcome after a posted reply carries `replied: true` and `asker`. New exported `isTerminalHandle` checks the handle form `term_` plus letters, digits, `_` or `-`.
- [x] `integrations/specsmd/src/run/questions/answer.ts` - delivery lines are written with `replied`, `asker`, `final` when present; a final failure prints the reason and exits 3; a `pending` reply prints a note with the confirm and redeliver commands. `--redeliver` refuses a final delivery with its recorded reason (exit 3, no Orca call, no new line), sends the wake only to the recorded asker after a delivery with `replied: true` (refused when no asker in the handle form is recorded), and keeps the earlier full redelivery for lines without `replied`. `--confirm-delivery` copies `replied` and `asker` into the confirmed line. The aborted-bolt and no-live-run checks moved into one helper used by the first delivery and by the wake-only redelivery.
- [x] `integrations/specsmd/src/run/questions/orca-import.ts` - a `question` or `escalation` message whose body has schema `aidlc-question/v1` and names another intent leaves no line in the log and is returned in the new `OrcaBatch.foreign`; `OrcaBatch` gains `isAcked` and `ackError`; a failed acknowledgement is returned instead of warned about.
- [x] `integrations/specsmd/src/run/questions/inbox.ts` - `Mailbox.read` returns the acknowledgement state, so `waitForNew` sleeps the 250 ms poll interval after a read whose acknowledgement failed; one acknowledgement warning per `inbox` call; one warning per other-intent message id naming the id and the intent; notices of a replayed batch are listed once per message id. `inbox --undelivered` does not list a final failed delivery.
- [x] `integrations/specsmd/src/run/questions/commands.ts` - `--timeout-ms` above 2147453647 exits 2 naming the bound, for `ask`, `ask --resume` and `inbox --wait`, before any Orca call (the `inbox` timeout is now parsed before the coordinator root is resolved); `readNotifySettings` runs at load in `answer` (all modes) and `inbox` (all modes, including `--undelivered` and `--import-result`), exit 5 naming `notify.command`.
- [x] `integrations/specsmd/src/run/questions/commit-events.ts` - status, branch check, staging and commit run inside `withEventLock` with the log lock wait (5 s); when the intent's `requirements.md` names `git.topic_branch` and the work tree is on another branch (only checked when the log has uncommitted lines), it rejects with `CommitEventsError` naming both branches before staging; without the intent directory it returns "not committed" as before.
- [x] `integrations/specsmd/src/run/questions/worktrees.ts` - `topicBranch` is exported for the branch check of the events commit.

## Decisions

- **Reply result with a `question` row but no `asker_handle`**: treated as final not deliverable as well, with the distinct reason `not deliverable: Orca names no asking terminal for the question row of the reply`. A redelivery would post the reply again and get the same result, so it cannot deliver; keeping it redeliverable would break the plan property "redeliveries after `replied: true` keep one reply".
- **Wait error other than timeout**: kept the earlier behaviour (attempt the wake), so a gone terminal is still recorded as `failed` / `reply+wake` with `terminal gone` (existing test in `orca-bridge.test.ts`); only a timeout or an unsatisfied wait counts as "not known to be idle".
- **Wake acceptance**: `delivered` requires `send.accepted === true` in the Orca result; a missing or false value is `failed` / `reply+wake` with `wake not accepted by terminal <handle>` (exit 1). Every fixture of an accepted send carries `accepted: true`.
- **Wake-only redelivery when the bolt cannot receive an answer**: the failed line (`bolt aborted` / `no run record`) keeps `replied: true` and `asker`, so a later redelivery still never posts the reply again.
- **Acknowledgement warning and foreign-intent warning live in `Mailbox`**: they are emitted once per `inbox` call even when Orca replays the batch on every read; `readOrcaMailbox` returns the facts (`isAcked`, `ackError`, `foreign`) instead of writing to stderr.
- **Branch check placement**: the check runs after the status shows uncommitted lines, so a call with nothing to commit returns "not committed" on any branch (callers in `src/run/integration.ts` and `src/git/commands/finish.ts` keep their behaviour for a clean log).
- **Resume of a legacy state file**: after re-issuing the ask with the timeout of the resume call, the state file stores that timeout, so a later resume repeats the parameters of the last re-issued call.

## Deviations

- `OrcaBatch` gains `ackError` and `foreign` besides the planned `isAcked`; they carry the warning texts to the caller that warns once per call. No other deviation from `vc-01-plan.md`.

## Conflicts Raised

None

## Finding settlement

| Finding | State | Evidence |
|---------|-------|----------|
| f-29f74920f98b | fixed | `question-path-resume-delivery.test.ts::resume of a died Orca ask > ask-resume-and-delivery#AC-1 re-issues a died ask with the stored timeout and retry key and the replay-checking Orca accepts it` |
| f-40e50d42c178 | fixed | `question-path-resume-delivery.test.ts::delivery of an answer to a plain Orca message row > ask-resume-and-delivery#AC-2 reports an answer to an escalation row as not deliverable with the reason and exit 3` (with the free-text, `--redeliver` and `--undelivered` tests of the same block) |
| f-f689a887a0ae | fixed | `question-path-resume-delivery.test.ts::delivery to the asker named by Orca > ask-resume-and-delivery#AC-3 records pending and not delivered when the idle wait of the asker times out` (with `... AC-3 records failed and not delivered when the asker is idle and the wake is rejected` and `... AC-2 --redeliver of a pending reply with a recorded asker sends the wake only`). Accepted cost per plan: an answer to a worker blocked in ask shows `pending` until `--confirm-delivery` or until `inbox --undelivered` lists it after 600 s |
| f-5229fae8367a | fixed | `question-path-log-hygiene.test.ts::back-off and bounds of the Orca question path > question-log-hygiene#AC-3 backs off after a failed ack of a replayed batch during inbox --wait` (with `... warns once about a failed ack in one inbox call`) |
| f-d164e6b735a8 | fixed | `question-path-log-hygiene.test.ts::back-off and bounds of the Orca question path > question-log-hygiene#AC-3 refuses --timeout-ms above 2147453647 for ask, ask --resume and inbox --wait with exit 2` |
| f-1449ca37aaf1 | fixed | `question-path-log-hygiene.test.ts::import of Orca questions of one intent > question-log-hygiene#AC-1 does not add a question body of another intent to the current log` (with `... warns once naming the message id and the other intent`). Documented limit: the batch is acknowledged, so the message is not routed to the log of the other intent; the warning names the message id and the intent for a manual follow-up |
| f-0ec3a11e7d08 | fixed | `question-path-log-hygiene.test.ts::events commit under the log lock and the branch check > question-log-hygiene#AC-2 waits for the event lock before it stages and commits` (with `... refuses to commit on a branch other than git.topic_branch and creates no commit`) |
| f-edecbaeb2f26 | fixed (answer, inbox) / accepted (autonomy commands) | Fixed: `question-path-log-hygiene.test.ts::notify.command validated at load > question-log-hygiene#AC-3 answer exits 5 naming notify.command when the notify block is invalid`, `... inbox --undelivered exits 5 ...`, `... inbox --import-result exits 5 ...`. Accepted: the autonomy commands under `src/autonomy` are outside the owned paths of this bolt and do not validate `notify:` at load; follow-up for the owner of `src/autonomy` |

## Green Gate

- Last green report: none yet (the gate runs after this attempt; red reports `verification/gates/red-0-1.json` .. `red-0-3.json`)
- Attempts in this round: 1
- Local runs: the four bolt test files (51 tests), the whole `src/run/questions/` directory with `src/run/integration.test.ts`, `src/run/integration-fixes.test.ts`, `src/run/finish.test.ts` and `src/git/commands/finish*.test.ts`, `hardening-finish.test.ts` (20 files, 225 tests) pass; `npm run typecheck` and `npm run lint` of the package pass with zero warnings. Prettier was not run locally (outside the permission profile); it runs with the green gate.

## Dependencies Added

- None

## Developer Notes

- A delivery line without `replied` keeps the earlier redelivery (the reply is posted again and an idle worker is woken), so logs written before this change behave as before.
- The stored asker is re-checked against the handle form before a wake-only redelivery; a line edited to a value of another form is refused, not used.
