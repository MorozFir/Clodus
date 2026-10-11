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
  "go-dynamic-subtest-names#AC-3":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-go-subtests.test.ts::createLock with a go profile > a file with literal t.Run names only keeps the static scan names"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns > literal-only content has no dynamic runs"
  "go-dynamic-subtest-names#EC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-go-subtests.test.ts::createLock with a go profile > a dynamic t.Run inside a literal t.Run is locked with the full path"
      - "integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns > counts a dynamic call nested in a literal call under its top-level function"
properties:
  - { ref: "go-dynamic-subtest-names#AC-2", test: "integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns properties > returns calls equal to the dynamic count and lists the function exactly when it is positive" }
extensions: {}
```

## Properties

- `go-dynamic-subtest-names#AC-2`: for any function body with n dynamic and m literal `t.Run` calls, `findDynamicRuns` returns `calls = n` and lists the function exactly when n > 0 - `integrations/specsmd/src/gate/tests/go-subtests.test.ts::findDynamicRuns properties > returns calls equal to the dynamic count and lists the function exactly when it is positive`; generator: 0-6 dynamic and 0-6 literal calls with random lowercase identifiers

## Manual Criteria

None.

## Extensions

None yet.
