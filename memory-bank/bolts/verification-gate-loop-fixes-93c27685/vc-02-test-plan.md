---
stage: test
bolt: verification-gate-loop-fixes-93c27685
created: 2026-11-02T15:30:00Z
---

# Test Plan - verification-gate (loop fixes)

## Summary

Four new test files with 26 tests, of which 2 are property tests (fast-check). The loop tests drive the `aidlc-gate`
CLI in-process (`runCli(createGateCli())`) on temporary git repositories (`Project` of the loop test helpers) and call
the pure advance rule `extensionStalled` on states and ledgers built by `makeState` and `seededLedger`. The coverage
tests run the real green gate (`runGreenGate`) on a temporary repository with a stand-in coverage command (a `node`
script that prints a given output, optionally writes `lcov.info`, and exits or sleeps), and call the pure parser
`parseFailingTests` on vitest and Go outputs. No test helper was changed.

Three stub files declared in `stub_files` provide the new interfaces; every stub raises `NotImplementedError`. The
behaviour that lives in existing files (phase table of `phases.ts`, `runPhase`/`runStatus`/`runResume`/`runRed` replies,
registration of `stub-files` in `gate-cli.ts`, coverage detail of `green.ts`, full output of `runStep`) cannot be
stubbed; its tests fail on assertions (`invalid transition`, `unknown command "stub-files"`, the old `next`, missing
`detail.reason`).

Existing test amended: `integrations/specsmd/src/gate/loop/gate-cli.test.ts` lists `stub-files` in `COMMANDS`, because
the plan registers the new command in `gate-cli.ts` and that test would otherwise fail after the lock
(`declares every command of design 7.1 and the result schema`, `help lists the commands`). It is not a planned test of
this bolt and is not listed in the traceability block.

Recorded deadlock: the state history of `bolt-execution-wiring-44ef99e2` (`decide` fix -> `extending-tests`, `escalate`
manual, `finding accept --kind deferred` for every load-bearing finding, `resume` -> `extending-tests`, abort). The
repro replays it for a legacy snapshot and for the single review round (`fix-pass` instead of `decide` fix). The
stalled state used by the `phase --set reporting` and reporting tests is the state that `resume` left before the change
(phase `extending-tests`, no escalation), set with `patchState` after the dispositions.

## Tests

- `integrations/specsmd/src/gate/loop/verify-loop-deadlock.test.ts` - replay of the recorded sequence for a legacy
  snapshot and for the single review round: the plain `resume` after the last disposition moves to `reporting`, the
  history entry `resume` names the reason (`no open finding`), `next` is the CP-C command; `phase --set reporting` leaves
  a stalled `extending-tests` of either rule; it is refused with exit 2 naming the open finding and writes nothing while
  a finding of the extension work is open; the phase table gives `extending-tests -> reporting` to `phase`
  (verify-loop-deadlock#AC-1). `status`, `phase` (already in phase) and `red --findings` report
  `aidlc-gate phase --bolt <id> --set reporting` as `next` in a stalled extension; `resume --extra-round` of a legacy
  snapshot without extension work reports it; `status` reports `red --findings` while the finding is open and the
  advance command after it is settled; `extensionStalled` returns `{ reason, command }` only for `extending-tests` with
  no lock pending, no pending test amendment and no OPEN finding in the extension work (single round: the fix pass
  selection; legacy: load-bearing and repro-required sets, including findings selected for the extra round), otherwise
  `null` (verify-loop-deadlock#AC-2)
- `integrations/specsmd/src/gate/loop/stub-files-amend.test.ts` - `aidlc-gate stub-files --files` in `planning` and in
  `test-authoring` before red replaces `config.stub_files`, keeps the phase and the rest of the snapshot, and logs the
  history event `stub-files` with the old list before `->` and the new list after it; entries are trimmed and
  deduplicated in order; `..` prefixes and segments, absolute paths and control characters are refused with exit 2,
  naming the entry, and change nothing; property: amending twice with the same list leaves the list
  (stub-files-amend#AC-1). Refused with exit 2 naming the phase and with state, ledger, conflicts, lock and `bolt.md`
  byte-identical in `locking`, `implementing`, `verifying`, and in `test-authoring` after a failed red attempt
  (stub-files-amend#AC-2)
- `integrations/specsmd/src/gate/tests/failing-tests.test.ts` - `parseFailingTests` reads `{ file, name }` from vitest
  `FAIL  <file> > <test path>` lines and from Go `--- FAIL: <name>` lines (top-level, parent and subtest) with the
  package of the following `FAIL <package>` line, empty file without such a line, two packages in one output; long
  hostile inputs finish in under 2 s (coverage-failure-names-test#AC-1). Coverage threshold, build failure, passing Go
  tests and a missing module give an empty list; property: any output without a `FAIL` line gives an empty list
  (coverage-failure-names-test#AC-2)
- `integrations/specsmd/src/gate/tests/coverage-failure-names-test.test.ts` - a coverage command that exits 1 with two
  vitest `FAIL` lines placed before 40 further lines (outside the 20-line tail) fails the coverage step with
  `detail.reason` `tests failed` and `detail.failing_tests` naming both tests and files, in the returned and in the
  written report, and the report stays valid; a Go failure is named with its package (coverage-failure-names-test#AC-1).
  A non-zero exit without a failing test line gives `coverage command exited with status 2`, a timeout gives
  `timed out`, a zero exit without `lcov.info` gives `no coverage data`; none of them carries `failing_tests`
  (coverage-failure-names-test#AC-2)

## Stubs

- `integrations/specsmd/src/gate/loop/advance.ts` - `extensionStalled(state, ledger, conflicts): ExtensionStall | null`
  and `ExtensionStall { reason, command }`; raises `NotImplementedError`
- `integrations/specsmd/src/gate/loop/commands-stub-files.ts` - `runStubFiles(cmd, clock): Promise<CommandOutcome>`, the
  handler of `aidlc-gate stub-files` (not registered yet); rejects with `NotImplementedError`
- `integrations/specsmd/src/gate/tests/failing-tests.ts` - `parseFailingTests(output): FailingTest[]` and
  `FailingTest { file, name }`; raises `NotImplementedError`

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
  "verify-loop-deadlock#AC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/verify-loop-deadlock.test.ts::verify-loop-deadlock AC-1 the recorded sequence advances when the last finding is settled > verify-loop-deadlock AC-1 legacy snapshot: decide fix, escalate, defer the load-bearing finding and resume ends in reporting"
      - "integrations/specsmd/src/gate/loop/verify-loop-deadlock.test.ts::verify-loop-deadlock AC-1 the recorded sequence advances when the last finding is settled > verify-loop-deadlock AC-1 single review round: fix-pass, escalate, defer the selected finding and resume ends in reporting"
      - "integrations/specsmd/src/gate/loop/verify-loop-deadlock.test.ts::verify-loop-deadlock AC-1 the recorded sequence advances when the last finding is settled > verify-loop-deadlock AC-1 phase --set reporting leaves a stalled extending-tests of either rule"
      - "integrations/specsmd/src/gate/loop/verify-loop-deadlock.test.ts::verify-loop-deadlock AC-1 the recorded sequence advances when the last finding is settled > verify-loop-deadlock AC-1 phase --set reporting is refused while a finding of the extension work is open and names it"
      - "integrations/specsmd/src/gate/loop/verify-loop-deadlock.test.ts::verify-loop-deadlock AC-1 the recorded sequence advances when the last finding is settled > verify-loop-deadlock AC-1 the phase table gives extending-tests to reporting to the phase command"
  "verify-loop-deadlock#AC-2":
    tests:
      - "integrations/specsmd/src/gate/loop/verify-loop-deadlock.test.ts::verify-loop-deadlock AC-2 a stalled extension is reported as advanceable > verify-loop-deadlock AC-2 status, phase and red --findings report the advance command in a stalled extending-tests"
      - "integrations/specsmd/src/gate/loop/verify-loop-deadlock.test.ts::verify-loop-deadlock AC-2 a stalled extension is reported as advanceable > verify-loop-deadlock AC-2 resume --extra-round of a legacy snapshot without extension work reports the advance command"
      - "integrations/specsmd/src/gate/loop/verify-loop-deadlock.test.ts::verify-loop-deadlock AC-2 a stalled extension is reported as advanceable > verify-loop-deadlock AC-2 the advance command is not reported while a finding is open and is reported once it is settled"
      - "integrations/specsmd/src/gate/loop/verify-loop-deadlock.test.ts::verify-loop-deadlock AC-2 a stalled extension is reported as advanceable > verify-loop-deadlock AC-2 extensionStalled names the reason and the advance command only when nothing is left to extend"
  "stub-files-amend#AC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/stub-files-amend.test.ts::stub-files-amend AC-1 the amend command updates the snapshot before red and logs the change > stub-files-amend AC-1 in planning the amend replaces config.stub_files and logs a stub-files history event"
      - "integrations/specsmd/src/gate/loop/stub-files-amend.test.ts::stub-files-amend AC-1 the amend command updates the snapshot before red and logs the change > stub-files-amend AC-1 in test-authoring before red the amend replaces config.stub_files and keeps the phase"
      - "integrations/specsmd/src/gate/loop/stub-files-amend.test.ts::stub-files-amend AC-1 the amend command updates the snapshot before red and logs the change > stub-files-amend AC-1 entries are trimmed and deduplicated with their order kept"
      - "integrations/specsmd/src/gate/loop/stub-files-amend.test.ts::stub-files-amend AC-1 the amend command updates the snapshot before red and logs the change > stub-files-amend AC-1 entries outside the repository, absolute or with control characters are refused and change nothing"
      - "integrations/specsmd/src/gate/loop/stub-files-amend.test.ts::stub-files-amend AC-1 the amend command updates the snapshot before red and logs the change > stub-files-amend AC-1 property: for any list of valid entries amending twice with the same list leaves the snapshot equal to the list deduplicated in order"
  "stub-files-amend#AC-2":
    tests:
      - "integrations/specsmd/src/gate/loop/stub-files-amend.test.ts::stub-files-amend AC-2 the amend command is refused after red > stub-files-amend AC-2 refused in locking, implementing and verifying with the phase named and the state unchanged"
      - "integrations/specsmd/src/gate/loop/stub-files-amend.test.ts::stub-files-amend AC-2 the amend command is refused after red > stub-files-amend AC-2 refused in test-authoring after a red attempt with the phase named and the state unchanged"
  "coverage-failure-names-test#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/failing-tests.test.ts::coverage-failure-names-test AC-1 parseFailingTests names the failing test and its file > coverage-failure-names-test AC-1 reads the file and the test path of vitest FAIL lines"
      - "integrations/specsmd/src/gate/tests/failing-tests.test.ts::coverage-failure-names-test AC-1 parseFailingTests names the failing test and its file > coverage-failure-names-test AC-1 reads Go FAIL lines with the package of the following FAIL package line"
      - "integrations/specsmd/src/gate/tests/failing-tests.test.ts::coverage-failure-names-test AC-1 parseFailingTests names the failing test and its file > coverage-failure-names-test AC-1 parses a long hostile output in bounded time"
      - "integrations/specsmd/src/gate/tests/coverage-failure-names-test.test.ts::coverage-failure-names-test AC-1 a coverage run failing on a test names the test and its file > coverage-failure-names-test AC-1 a vitest failure outside the last lines is named with its file in the coverage step"
      - "integrations/specsmd/src/gate/tests/coverage-failure-names-test.test.ts::coverage-failure-names-test AC-1 a coverage run failing on a test names the test and its file > coverage-failure-names-test AC-1 a Go failure is named with its package in the coverage step"
  "coverage-failure-names-test#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/failing-tests.test.ts::coverage-failure-names-test AC-2 parseFailingTests invents no test name > coverage-failure-names-test AC-2 returns an empty list for output that fails for another reason"
      - "integrations/specsmd/src/gate/tests/failing-tests.test.ts::coverage-failure-names-test AC-2 parseFailingTests invents no test name > coverage-failure-names-test AC-2 property: for any coverage output that contains no FAIL test line parseFailingTests returns an empty list"
      - "integrations/specsmd/src/gate/tests/coverage-failure-names-test.test.ts::coverage-failure-names-test AC-2 a coverage run failing for another reason names the reason only > coverage-failure-names-test AC-2 a non-zero exit without a failing test names the exit status and lists no test"
      - "integrations/specsmd/src/gate/tests/coverage-failure-names-test.test.ts::coverage-failure-names-test AC-2 a coverage run failing for another reason names the reason only > coverage-failure-names-test AC-2 a timed out coverage command names the timeout and lists no test"
      - "integrations/specsmd/src/gate/tests/coverage-failure-names-test.test.ts::coverage-failure-names-test AC-2 a coverage run failing for another reason names the reason only > coverage-failure-names-test AC-2 a successful coverage command without coverage data names the missing data and lists no test"
properties:
  - ref: "coverage-failure-names-test#AC-2"
    test: "integrations/specsmd/src/gate/tests/failing-tests.test.ts::coverage-failure-names-test AC-2 parseFailingTests invents no test name > coverage-failure-names-test AC-2 property: for any coverage output that contains no FAIL test line parseFailingTests returns an empty list"
  - ref: "stub-files-amend#AC-1"
    test: "integrations/specsmd/src/gate/loop/stub-files-amend.test.ts::stub-files-amend AC-1 the amend command updates the snapshot before red and logs the change > stub-files-amend AC-1 property: for any list of valid entries amending twice with the same list leaves the snapshot equal to the list deduplicated in order"
extensions: {}
```

## Properties

- `coverage-failure-names-test#AC-2`: for any coverage output that contains no `FAIL` test line, `parseFailingTests`
  returns an empty list - `integrations/specsmd/src/gate/tests/failing-tests.test.ts::coverage-failure-names-test AC-2
  parseFailingTests invents no test name > coverage-failure-names-test AC-2 property: for any coverage output that
  contains no FAIL test line parseFailingTests returns an empty list`; generator: up to 30 lines, each a realistic
  passing vitest/Go/coverage line or an arbitrary string of up to 80 characters without `FAIL`; 300 runs
- `stub-files-amend#AC-1`: for any list of valid entries, amending twice with the same list leaves the snapshot equal to
  the list, deduplicated with order kept - `integrations/specsmd/src/gate/loop/stub-files-amend.test.ts::stub-files-amend
  AC-1 the amend command updates the snapshot before red and logs the change > stub-files-amend AC-1 property: for any
  list of valid entries amending twice with the same list leaves the snapshot equal to the list deduplicated in order`;
  generator: 1 to 6 entries from a pool of repo-relative paths (repeats likely), each padded with up to two spaces;
  12 runs on one project in `planning`

## Manual Criteria

- none

## Extensions

Tests added in the verify loop, one entry per load-bearing finding. Record the same links in the `extensions` map of
the traceability block with the lock epoch that included them.

- none
