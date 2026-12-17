---
stage: test
bolt: lock-test-names-go-helpers
created: 2026-10-11T15:30:00Z
---

# Test Plan - lock-test-names-go-helpers

## Summary

24 tests in 2 new test files, 1 property test. `go-helpers.test.ts` covers the owner ranges of `findDynamicRuns`,
the new `packageDynamicRuns` (directory widening, test utility package imports) and `goSubtestNames` (names across
files, functions reported without subtests). `lock-go-helpers.test.ts` drives `createLock` with a go profile on
temporary repositories built from the new fixtures under `testdata/go-subtests/` (`helpers/`, `utilpkg/`, `bench/`,
`early/`, `skipped/`, `empty/`): runner names compared with an independent `go test -json` run, scan fallbacks with the
widened tests counted, dynamic benchmark runs that start no run, and the runner-to-scan rule at epoch 2. Tests that run
`go` use `it.skipIf(!HAS_GO)` (EC-2).

## Tests

- `integrations/specsmd/src/gate/tests/go-helpers.test.ts` - go-subtest-owner-ranges AC-1, AC-2, AC-3, EC-1
- `integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts` - go-subtest-owner-ranges AC-1, AC-2, AC-3, AC-4, EC-1
- `integrations/specsmd/testdata/go-subtests/` - new fixtures: `helpers/`, `utilpkg/`, `bench/`, `early/`, `skipped/`, `empty/`

## Stubs

- `integrations/specsmd/src/gate/tests/go-subtests.ts` - `NotImplementedError` (new export), `GoFileRuns` (new interface: `GoDynamicRuns` plus `tests`, `helper`), `scanGoRuns` and `packageDynamicRuns` (raise the sentinel); `GoDynamicRuns` and `findDynamicRuns` keep their shape

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "go-subtest-owner-ranges#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock with a dynamic t.Run in a helper of another file > a table helper in another test file gives the names of the run"
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock with a dynamic t.Run in a helper of another file > a literal test file of the package of a helper is locked with the names of the run"
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock with a dynamic t.Run in a helper of another file > a package of helpers that cannot be run falls back to scan with the widened tests counted"
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock with a dynamic t.Run in a test utility package > a helper in a testutil package gives the names of the run"
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock with a dynamic t.Run in a test utility package > a testutil package that cannot be run falls back to scan with the importing test counted"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::packageDynamicRuns > a helper in one test file makes every test function of the directory dynamic"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::packageDynamicRuns > a test file importing a utility package with a dynamic run is dynamic"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::packageDynamicRuns > a utility package whose dynamic run is in a benchmark does not make its importers dynamic"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::packageDynamicRuns > files without dynamic runs give an empty result"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::goSubtestNames across files > reports the names a helper in another file creates for every test of the package"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::goSubtestNames across files > reports the names a utility package helper creates for the importing test"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::findDynamicRuns owner ranges > a dynamic run outside every range is a helper call and lists all tests"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::findDynamicRuns owner ranges > a file without dynamic runs lists its test names and no helper"
  "go-subtest-owner-ranges#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock with a dynamic run in a benchmark > literal tests next to a dynamic benchmark run keep the scan names and make no run"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::findDynamicRuns owner ranges > dynamic runs in Benchmark, Fuzz and Example functions are ignored"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::findDynamicRuns owner ranges > a dynamic run in a Test function is counted next to ignored runs of a benchmark"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::findDynamicRuns owner range properties > literal tests with dynamic runs in benchmarks, fuzz targets and examples have no dynamic functions"
  "go-subtest-owner-ranges#AC-3":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock with a dynamic test that fails before its loop > falls back to scan with unresolved titles and a warning"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::goSubtestNames for functions without subtests > a failed or skipped dynamic function without subtests is not obtained and a passing one is resolved"
  "go-subtest-owner-ranges#AC-4":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock additive check for Go files > a changed Go file that moves from runner to scan is refused"
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock additive check for Go files > the same transition is accepted with an amendment covering the file"
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock additive check for Go files > an unchanged Go file moving from runner to scan is not refused"
  "go-subtest-owner-ranges#EC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock with a dynamic t.Run in a helper of another file > a helper called from two test functions locks the names of both"
      - "integrations/specsmd/src/gate/tests/go-helpers.test.ts::packageDynamicRuns > a helper called from two test functions lists both of them"
  "go-subtest-owner-ranges#EC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock with a dynamic t.Run in a helper of another file > a table helper in another test file gives the names of the run"
      - "integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts::createLock with a dynamic test that fails before its loop > falls back to scan with unresolved titles and a warning"
extensions:
  "f-4c9397a295ec":
    tests:
      - "integrations/specsmd/src/gate/tests/go-helpers-round1.test.ts::packageDynamicRuns for a test file inside a utility package > a test file next to the dynamic helper of its own package is dynamic"
      - "integrations/specsmd/src/gate/tests/lock-go-helpers-round1.test.ts::createLock for a test file inside a utility package > a test of the utility package itself is locked with the names of the run"
      - "integrations/specsmd/src/gate/tests/lock-go-helpers-round1.test.ts::createLock for a test file inside a utility package > a utility package test that cannot be run falls back to scan with the test counted"
    epoch: 2
  "f-712fe5aa3cd7":
    tests:
      - "integrations/specsmd/src/gate/tests/go-helpers-round1.test.ts::packageDynamicRuns for a test file inside a utility package > a test file next to the dynamic helper of its own package is dynamic"
      - "integrations/specsmd/src/gate/tests/lock-go-helpers-round1.test.ts::createLock for a test file inside a utility package > a test of the utility package itself is locked with the names of the run"
      - "integrations/specsmd/src/gate/tests/lock-go-helpers-round1.test.ts::createLock for a test file inside a utility package > a utility package test that cannot be run falls back to scan with the test counted"
    epoch: 2
  "f-5280d89c61fc":
    tests:
      - "integrations/specsmd/src/gate/tests/go-helpers-round1.test.ts::findDynamicRuns for helpers named like Go entry points > a helper with a Fuzz prefix and a lower-case continuation in a test file is a helper"
      - "integrations/specsmd/src/gate/tests/go-helpers-round1.test.ts::findDynamicRuns for helpers named like Go entry points > a helper with an Example prefix in a utility file widens its importers"
    epoch: 2
  "f-0344c63c053f":
    tests:
      - "integrations/specsmd/src/gate/tests/go-helpers-round1.test.ts::packageDynamicRuns with comments in import blocks > an import block with a parenthesis in a comment still widens the importer"
    epoch: 2
properties:
  - { ref: "go-subtest-owner-ranges#AC-2", test: "integrations/specsmd/src/gate/tests/go-helpers.test.ts::findDynamicRuns owner range properties > literal tests with dynamic runs in benchmarks, fuzz targets and examples have no dynamic functions" }
```

## Properties

- `go-subtest-owner-ranges#AC-2`: for any literal-only test functions and any dynamic `.Run` calls inside Benchmark, Fuzz and Example functions, `findDynamicRuns` returns no functions and zero calls - `integrations/specsmd/src/gate/tests/go-helpers.test.ts::findDynamicRuns owner range properties > literal tests with dynamic runs in benchmarks, fuzz targets and examples have no dynamic functions`

## Manual Criteria

None. EC-2 is covered by the `it.skipIf(!HAS_GO)` guard of every test that runs `go` (listed above).

## Extensions

Round 1 repro tests (epoch 2), in `go-helpers-round1.test.ts` and `lock-go-helpers-round1.test.ts`; new fixtures `testdata/go-subtests/selfpkg/`. All fail against the current code on an assertion.

- `f-4c9397a295ec` (epoch 2): Test file inside a utility package is not widened - `integrations/specsmd/src/gate/tests/go-helpers-round1.test.ts::packageDynamicRuns for a test file inside a utility package > a test file next to the dynamic helper of its own package is dynamic`; `integrations/specsmd/src/gate/tests/lock-go-helpers-round1.test.ts::createLock for a test file inside a utility package > a test of the utility package itself is locked with the names of the run`; `integrations/specsmd/src/gate/tests/lock-go-helpers-round1.test.ts::createLock for a test file inside a utility package > a utility package test that cannot be run falls back to scan with the test counted`
- `f-712fe5aa3cd7` (epoch 2): Test file inside a utility package is not widened (same defect) - `integrations/specsmd/src/gate/tests/go-helpers-round1.test.ts::packageDynamicRuns for a test file inside a utility package > a test file next to the dynamic helper of its own package is dynamic`; `integrations/specsmd/src/gate/tests/lock-go-helpers-round1.test.ts::createLock for a test file inside a utility package > a test of the utility package itself is locked with the names of the run`; `integrations/specsmd/src/gate/tests/lock-go-helpers-round1.test.ts::createLock for a test file inside a utility package > a utility package test that cannot be run falls back to scan with the test counted`
- `f-5280d89c61fc` (epoch 2): Helpers named like Fuzz/Example/Test entry points - `integrations/specsmd/src/gate/tests/go-helpers-round1.test.ts::findDynamicRuns for helpers named like Go entry points > a helper with a Fuzz prefix and a lower-case continuation in a test file is a helper`; `integrations/specsmd/src/gate/tests/go-helpers-round1.test.ts::findDynamicRuns for helpers named like Go entry points > a helper with an Example prefix in a utility file widens its importers`
- `f-0344c63c053f` (epoch 2): Import block parsing stops at a ')' inside a comment - `integrations/specsmd/src/gate/tests/go-helpers-round1.test.ts::packageDynamicRuns with comments in import blocks > an import block with a parenthesis in a comment still widens the importer`


## Delegated Decisions

- 2026-10-11: red gate `red-0-1` passed on attempt 1 (24 of 24 planned tests failed for an accepted reason: 17
  `assertion`, 7 `not-implemented`); lock epoch 1 written (207 files, warnings: none).
- CP-B approved by Egor Morozov (delegated full automation, recommended option: approve the oracle).

## Amendments

- Conflict `c-c16b6370b29d` (resolved `test-wrong`, approved by Egor Morozov), tests in
  `integrations/specsmd/src/gate/tests/go-helpers.test.ts` (titles unchanged):
  - `findDynamicRuns owner range properties > literal tests with dynamic runs in benchmarks, fuzz targets and examples have no dynamic functions`:
    generated identifiers now start with an upper-case letter (`/^[A-Z][a-z]{2,7}$/`), so `Benchmark<name>`,
    `Fuzz<name>`, `Example<name>` are valid entry-point names under the approved prefix rule (f-5280d89c61fc).
  - `packageDynamicRuns > a utility package whose dynamic run is in a benchmark does not make its importers dynamic`:
    the benchmark moved from `utilpkg/testutil/testutil.go` to `utilpkg/testutil/bench_test.go`, since owner ranges
    apply only in `_test.go` files; expectation (`size` 0) unchanged.
