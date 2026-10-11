---
stage: test
bolt: lock-test-names-go-subtests
created: 2026-10-11T13:40:00Z
---

# Test Plan - lock-test-names

## Summary

21 tests in 2 new test files, 1 property test, no manual criteria. `go-subtests.test.ts` covers the static detector
`findDynamicRuns` and `goSubtestNames` (reported names compared with an independent `go test -json` run, build failure,
null `test_selected`, command that cannot start, timeout); `lock-go-subtests.test.ts` drives `createLock` with a go
profile on temporary repositories built from `testdata/go-subtests/` (table-driven, nested, literal-only, non-building
package, fallbacks with the warning text of the plan). Tests that run `go` are skipped when the toolchain is absent.
One stub module is created; its bodies raise `NotImplementedError`.

## Tests

- `integrations/specsmd/src/gate/tests/go-subtests.test.ts` - `findDynamicRuns` (counts, comments and strings, nesting, literal-only), property of the call count, `goSubtestNames` (reported names, absent files, failures) - go-dynamic-subtest-names AC-1, AC-2, AC-3, EC-1
- `integrations/specsmd/src/gate/tests/lock-go-subtests.test.ts` - `createLock` for the go profile: runner names, nested full path, scan fallbacks with warning, literal-only file - go-dynamic-subtest-names AC-1, AC-2, AC-3, EC-1
- `integrations/specsmd/testdata/go-subtests/` - fixtures: `go.mod`, `table_test.go`, `nested_test.go`, `literal_test.go`, `broken/broken_test.go`

## Stubs

- `integrations/specsmd/src/gate/tests/go-subtests.ts` - `NotImplementedError`, `GoDynamicRuns`, `findDynamicRuns`, `GoSubtestOutcome`, `goSubtestNames`; raise the sentinel

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "go-dynamic-subtest-names#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-go-subtests.test.ts::createLock with a go profile > table-driven subtests are locked with the names of a go test -json run"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::goSubtestNames > returns the reported names of the dynamic functions"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::goSubtestNames > omits files without dynamic runs"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with composite names > a name built from a literal prefix and a variable is dynamic"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with composite names > a literal followed by a call or a format is dynamic and a lone literal is not"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with composite Go subtest names > a name built from a literal prefix is locked with the names of the run"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with composite Go subtest names > a name built from a literal prefix counts as unresolved when the run cannot start"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with TestMain and helpers > TestMain is not a dynamic test function"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with TestMain and helpers > a file with TestMain and a table test lists only the table test"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with TestMain > a file with TestMain only does not start a run"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with TestMain > a table test sharing a file with TestMain is locked with the names of the run"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::goSubtestNames with aborted runs > reports a run whose subtest panicked after the first case as not obtained"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with a run that panics > a table test whose second case panics falls back to scan with the call count"
  "go-dynamic-subtest-names#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-go-subtests.test.ts::createLock with a go profile > a package that does not build falls back to scan with the dynamic call count"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests.test.ts::createLock with a go profile > a run that cannot start falls back to scan with a warning"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests.test.ts::createLock with a go profile > a run that times out falls back to scan with a warning"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests.test.ts::createLock with a go profile > test_selected null falls back to scan and names the command"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns > counts dynamic calls and lists their functions"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns > counts the dynamic calls of the non-building fixture"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns > ignores comments, strings and literal names in both quote styles"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns > reports the functions of the table fixture and none for the plain one"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns > sorts function names and counts them once"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::goSubtestNames > reports a package that does not build as not obtained"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::goSubtestNames > names commands.test_selected when it is null"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::goSubtestNames > reports a command that cannot start without throwing"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::goSubtestNames > stops a command that exceeds the timeout and reports it"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with TestMain and helpers > a dynamic call in a helper lists every test function of the file"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with a dynamic t.Run in a helper > a helper called from a test function is locked with the names of the run"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::goSubtestNames with aborted runs > reports a run whose first subtest panicked in a stub as not obtained"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with a run that panics > a table test whose stub panics in the first case falls back to scan with the call count"
  "go-dynamic-subtest-names#AC-3":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-go-subtests.test.ts::createLock with a go profile > a file with literal t.Run names only keeps the static scan names"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns > literal-only content has no dynamic runs"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns ignores calls that are not t.Run > a Run call without arguments inside a literal subtest is not dynamic"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns ignores calls that are not t.Run > a Run call with a single argument is not dynamic"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns ignores calls that are not t.Run > a Run call with a nested argument list counts its arguments by depth"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with calls that are not t.Run > a Run call without arguments in a literal subtest does not start a run"
  "go-dynamic-subtest-names#EC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-go-subtests.test.ts::createLock with a go profile > a dynamic t.Run inside a literal t.Run is locked with the full path"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns > counts a dynamic call nested in a literal call under its top-level function"
properties:
  - { ref: "go-dynamic-subtest-names#AC-2", test: "integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns properties > returns calls equal to the dynamic count and lists the function exactly when it is positive" }
extensions:
  "f-9030ed8157fb":
    tests:
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with composite names > a name built from a literal prefix and a variable is dynamic"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with composite names > a literal followed by a call or a format is dynamic and a lone literal is not"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with composite Go subtest names > a name built from a literal prefix is locked with the names of the run"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with composite Go subtest names > a name built from a literal prefix counts as unresolved when the run cannot start"
    epoch: 2
  "f-bc940728e776":
    tests:
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with composite names > a name built from a literal prefix and a variable is dynamic"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with composite Go subtest names > a name built from a literal prefix is locked with the names of the run"
    epoch: 2
  "f-4ae4bfc717fb":
    tests:
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns ignores calls that are not t.Run > a Run call without arguments inside a literal subtest is not dynamic"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns ignores calls that are not t.Run > a Run call with a single argument is not dynamic"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns ignores calls that are not t.Run > a Run call with a nested argument list counts its arguments by depth"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with calls that are not t.Run > a Run call without arguments in a literal subtest does not start a run"
    epoch: 2
  "f-9d1ae9ef1350":
    tests:
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with TestMain and helpers > TestMain is not a dynamic test function"
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with TestMain and helpers > a file with TestMain and a table test lists only the table test"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with TestMain > a file with TestMain only does not start a run"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with TestMain > a table test sharing a file with TestMain is locked with the names of the run"
    epoch: 2
  "f-3cabca02f04c":
    tests:
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with TestMain and helpers > a dynamic call in a helper lists every test function of the file"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with a dynamic t.Run in a helper > a helper called from a test function is locked with the names of the run"
    epoch: 2
  "f-1a5820b0dcd4":
    tests:
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::goSubtestNames with aborted runs > reports a run whose first subtest panicked in a stub as not obtained"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with a run that panics > a table test whose stub panics in the first case falls back to scan with the call count"
    epoch: 2
  "f-b7a67b7878c6":
    tests:
      - "integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::goSubtestNames with aborted runs > reports a run whose subtest panicked after the first case as not obtained"
      - "integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with a run that panics > a table test whose second case panics falls back to scan with the call count"
    epoch: 2
```

## Properties

- `go-dynamic-subtest-names#AC-2`: for any function body with n dynamic and m literal `t.Run` calls, `findDynamicRuns` returns `calls = n` and lists the function exactly when n > 0 - `integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns properties > returns calls equal to the dynamic count and lists the function exactly when it is positive`; generator: 0-6 dynamic and 0-6 literal calls with random lowercase identifiers

## Manual Criteria

None.

## Extensions

Round 1 repro tests (epoch 2), in `go-subtests-round1.test.ts` and `lock-go-subtests-round1.test.ts`. All fail against the current code on an assertion.

- `f-9030ed8157fb` (epoch 2): Definition of a dynamic t.Run call: starts-with-literal vs non-literal name - `integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with composite names > a name built from a literal prefix and a variable is dynamic`; `integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with composite names > a literal followed by a call or a format is dynamic and a lone literal is not`; `integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with composite Go subtest names > a name built from a literal prefix is locked with the names of the run`; `integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with composite Go subtest names > a name built from a literal prefix counts as unresolved when the run cannot start`
- `f-bc940728e776` (epoch 2): t.Run name built from a literal prefix is treated as literal and locked wrong - `integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with composite names > a name built from a literal prefix and a variable is dynamic`; `integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with composite Go subtest names > a name built from a literal prefix is locked with the names of the run`
- `f-4ae4bfc717fb` (epoch 2): Any .Run() call counts as dynamic t.Run - `integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns ignores calls that are not t.Run > a Run call without arguments inside a literal subtest is not dynamic`; `integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns ignores calls that are not t.Run > a Run call with a single argument is not dynamic`; `integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns ignores calls that are not t.Run > a Run call with a nested argument list counts its arguments by depth`; `integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with calls that are not t.Run > a Run call without arguments in a literal subtest does not start a run`
- `f-9d1ae9ef1350` (epoch 2): TestMain with m.Run() is treated as a dynamic function - `integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with TestMain and helpers > TestMain is not a dynamic test function`; `integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with TestMain and helpers > a file with TestMain and a table test lists only the table test`; `integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with TestMain > a file with TestMain only does not start a run`; `integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with TestMain > a table test sharing a file with TestMain is locked with the names of the run`
- `f-3cabca02f04c` (epoch 2): Dynamic t.Run in a helper function is counted but neither resolved nor reported - `integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::findDynamicRuns with TestMain and helpers > a dynamic call in a helper lists every test function of the file`; `integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with a dynamic t.Run in a helper > a helper called from a test function is locked with the names of the run`
- `f-1a5820b0dcd4` (epoch 2): A run that panics or stops early is accepted as a complete subtest listing - `integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::goSubtestNames with aborted runs > reports a run whose first subtest panicked in a stub as not obtained`; `integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with a run that panics > a table test whose stub panics in the first case falls back to scan with the call count`
- `f-b7a67b7878c6` (epoch 2): Truncated go test run is accepted as a complete name list - `integrations/specsmd/src/gate/tests/go-subtests-round1.test.ts::goSubtestNames with aborted runs > reports a run whose subtest panicked after the first case as not obtained`; `integrations/specsmd/src/gate/tests/lock-go-subtests-round1.test.ts::createLock with a run that panics > a table test whose second case panics falls back to scan with the call count`

## Approved Deviations

- Amendment (conflict `c-f9119d01157d`, resolution test-wrong, approved by Egor Morozov): five tests in `lock-go-subtests-round1.test.ts` asserted `warnings` equal to `[]` for a go profile without `commands.list`. Plan decision 6 keeps the "commands.list is not configured" warning emitted by `createLock` for every go-profile lock. The assertions now require that no warning contains "Go subtest names come from the static scan". Test titles are unchanged.
