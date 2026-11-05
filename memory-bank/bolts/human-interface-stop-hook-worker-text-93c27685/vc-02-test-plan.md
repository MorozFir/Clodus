---
stage: test
bolt: human-interface-stop-hook-worker-text-93c27685
created: 2026-11-05T16:00:00Z
---

# Test Plan - human-interface

## Summary

One test file, `integrations/specsmd/src/hook/stop-hook-worker-text.test.ts`, holds 5 tests in two describe blocks,
one for each criterion. AC-1 has 3 tests, AC-2 has 2. Two of the tests are property tests (fast-check, run with
`fc.check` and asserted with `expect`, so a counterexample fails an assertion). Tables of cases are iterated inside a
single test, so the test names match the planned names exactly. The tests call the existing export `mainStop` of
`session.ts`. The plan adds no interfaces, so no stubs were written.

Fixture: `makeHookRepo` creates a repository with one bolt state, and the session runs in it (`CLAUDE_PROJECT_DIR` is
stubbed to its real path). The bolt has no `bolt.md`, so `runsElsewhere` treats it as executed by the session. The
worker marker is passed as `env.vars = { AIDLC_ROLE: "worker" }`, and a role run as `agentId` of the hook input.

Expected behavior, taken from the story and the interpretation in `vc-01-plan.md`:

- Worker in phase implementing (a command the coordinator runs). The feedback contains the message `run green`, names
  the coordinator, and tells the worker to wait. It contains neither `Continue with` nor `aidlc-gate green`.
- Every other blocking stop keeps the exact text of `stopReason` before this bolt:
  `Bolt <id> is in phase <phase>[ (round <n>)], which runs without a human. Continue with: <next command>. To hand over
  to a human instead run: aidlc-gate escalate --bolt <id> --reason <text>.` The next commands are written literally:
  `green`, `ingest --round <n>`, `tally --round <n>`, `decide`, and `red --findings` (no pending lock).

All 5 tests fail on the current code with an `AssertionError`. A test that only checked an unchanged text would pass
today, so each AC-2 test ends with a contrast step: the same session, stopped by a worker in phase implementing, gets
a text that differs from the original and satisfies the AC-1 assertions. Before the change, both AC-2 tests pass
their unchanged-text assertions, including the property, and fail only at this contrast step. After the change, the
whole test passes only if the worker-specific text is confined to phase implementing.

## Tests

- `integrations/specsmd/src/hook/stop-hook-worker-text.test.ts`, `stop-hook-worker-text#AC-1`, 3 tests:
  - Property: for any round 0..50, a worker (`AIDLC_ROLE=worker`) in phase implementing is blocked. The reason names
    `run green`, the coordinator and waiting, and does not contain `Continue with` or `aidlc-gate green`.
  - A role run with an agent id, with no process variables and with `AIDLC_ROLE=coordinator`, gets the worker text
    (the `isWorker` predicate).
  - Phase-entry cycle of a worker: block with the worker text, then allow (1 `stop-blocked` event, phase unchanged).
    After the loop re-enters implementing: block with the worker text again, then allow (2 events).
- `integrations/specsmd/src/hook/stop-hook-worker-text.test.ts`, `stop-hook-worker-text#AC-2`, 2 tests:
  - Property: for any phase of verifying, triaging, deciding and extending-tests and any round 0..50, the reason for a
    worker equals the exact original text and the reason for a session without a marker. Contrast step: a worker in
    implementing gets a different text that satisfies AC-1.
  - Sessions without a worker marker in phase implementing: no `vars`, `AIDLC_ROLE` unset, `AIDLC_ROLE` empty, and
    `AIDLC_ROLE=coordinator`, with rounds 0..3. Each gets the exact original text and 1 `stop-blocked` event.
    Contrast step: a worker on the same state gets a different text that satisfies AC-1.

The mapping `aidlc-gate checkpoint --name plan|tests|report` -> `CP-A ready|CP-B ready|CP-C ready` from the
interpretation cannot be reached through `mainStop` today. No automatic phase has `checkpoint` as its next command, so
it is not tested here. It is a design note for a later change of `AUTOMATIC_PHASES`, not part of the criteria.

## Stubs

None. `stub_files` in the plan is `[]`, and the tests use only existing exports.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "stop-hook-worker-text#AC-1":
    tests:
      - "integrations/specsmd/src/hook/stop-hook-worker-text.test.ts::worker stop in a phase run by the coordinator (stop-hook-worker-text#AC-1) > tells a worker in phase implementing to send 'run green' and wait"
      - "integrations/specsmd/src/hook/stop-hook-worker-text.test.ts::worker stop in a phase run by the coordinator (stop-hook-worker-text#AC-1) > treats a role run (agent id) like a worker"
      - "integrations/specsmd/src/hook/stop-hook-worker-text.test.ts::worker stop in a phase run by the coordinator (stop-hook-worker-text#AC-1) > still blocks once per phase entry for a worker"
  "stop-hook-worker-text#AC-2":
    tests:
      - "integrations/specsmd/src/hook/stop-hook-worker-text.test.ts::stop with a command the session runs itself (stop-hook-worker-text#AC-2) > keeps the original text for a worker in verifying, triaging, deciding, extending-tests"
      - "integrations/specsmd/src/hook/stop-hook-worker-text.test.ts::stop with a command the session runs itself (stop-hook-worker-text#AC-2) > keeps the original text for a session without a worker marker in phase implementing"
properties:
  - { ref: "stop-hook-worker-text#AC-1", test: "integrations/specsmd/src/hook/stop-hook-worker-text.test.ts::worker stop in a phase run by the coordinator (stop-hook-worker-text#AC-1) > tells a worker in phase implementing to send 'run green' and wait" }
  - { ref: "stop-hook-worker-text#AC-2", test: "integrations/specsmd/src/hook/stop-hook-worker-text.test.ts::stop with a command the session runs itself (stop-hook-worker-text#AC-2) > keeps the original text for a worker in verifying, triaging, deciding, extending-tests" }
extensions: {}
```

## Properties

- `stop-hook-worker-text#AC-1`: For any round, a blocking feedback to a worker session in phase implementing SHALL
  contain the message `run green` and SHALL NOT contain `Continue with: aidlc-gate green` -
  `integrations/specsmd/src/hook/stop-hook-worker-text.test.ts::worker stop in a phase run by the coordinator (stop-hook-worker-text#AC-1) > tells a worker in phase implementing to send 'run green' and wait`;
  generator: round `fc.integer({ min: 0, max: 50 })`, 25 runs.
- `stop-hook-worker-text#AC-2`: For any automatic phase other than implementing, and any round, the feedback SHALL be
  identical for a worker session and for a session without a worker marker -
  `integrations/specsmd/src/hook/stop-hook-worker-text.test.ts::stop with a command the session runs itself (stop-hook-worker-text#AC-2) > keeps the original text for a worker in verifying, triaging, deciding, extending-tests`;
  generator: phase `fc.constantFrom(verifying, triaging, deciding, extending-tests)`, round
  `fc.integer({ min: 0, max: 50 })`, 40 runs.

## Manual Criteria

None.

## Extensions

None.
