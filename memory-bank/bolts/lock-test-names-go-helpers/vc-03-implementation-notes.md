---
stage: implement
bolt: lock-test-names-go-helpers
created: 2026-10-11T16:00:00Z
---

# Implementation Notes - lock-test-names

## Summary

Dynamic `t.Run` detection for Go now works per owner function and per package directory. Benchmark, fuzz and example
functions bound their own ranges and their dynamic runs are ignored. Helpers in other `_test.go` files and in test
utility packages make the affected test functions dynamic, and a dynamic function that the run reports as failed or
skipped without any subtest makes the file "names not obtained". The locked tests of this bolt and of the previous
Go bolts pass.

## Files Changed

- [x] `integrations/specsmd/src/gate/tests/go-subtests.ts` - owner ranges (`scanGoRuns`; `findDynamicRuns` delegates to it), package rules (`packageDynamicRuns`), import path extraction, and `goSubtestNames` working on the package-level result with the no-subtests rule. `NotImplementedError` stays exported but is no longer used.
- [x] `integrations/specsmd/src/gate/tests/lock.ts` - only the Go branch `applyGoSubtestNames`: reads every locked scanned `.go` file, takes dynamic functions and call counts from `packageDynamicRuns`, passes all files to `goSubtestNames`; import line updated.
- [x] `memory-bank/bolts/lock-test-names-go-helpers/vc-03-implementation-notes.md` - this document.

## Decisions

- **Owner ranges**: top-level `func Benchmark*`, `Fuzz*`, `Example*` are ranges without a name; a dynamic call inside them is neither counted nor a helper call. A dynamic call outside every range is a helper call and adds all test functions of the file.
- **Directory widening**: a helper call in any `_test.go` file makes every test function of every `_test.go` file of that directory dynamic.
- **Utility packages**: a non-`_test.go` file with a helper call registers the last element of its directory; a `_test.go` file with an import path equal to that element or ending with `/<element>` becomes dynamic as a whole (deliberate over-approximation). Imports are read from single and grouped import declarations on the raw text.
- **Call count**: own dynamic calls plus one for each function widened without an own dynamic call, so a fallback always reports unresolved titles for widened files.
- **Not obtained**: the reported top-level event of a dynamic function with status `failed` or `skipped` and no `Name/...` event gives the reason `<TestX> reported no subtests`; a passing function without subtests resolves to its own name. `runDirectory` now returns names with statuses.
- **Additive check (AC-4)**: no change in `lock.ts`, as planned; the rule of `additiveViolations` applies to Go files.

## Deviations

None.

## Conflicts Raised

None.

## Green Gate

- `green-0-1`: exit 3, step `test` failed on `test/e2e/oscillation.test.ts` (`Test timed out in 120000ms`); the
  machine load average was 42 on 14 cores (full suites of two other worktrees). The scenario uses the ts profile and
  no Go code; run alone it timed out the same way under that load.
- `green-0-2`: exit 3; tamper, build, typecheck, lint, test and stability (3 runs, 24 tests, 0 unreported) passed;
  step `coverage` failed with 2 failed test files under load. A manual run of the same coverage command right after
  passed 115 of 115 files and 2213 of 2213 tests, so the failures were load-induced timeouts, not defects.
- `green-0-3`: exit 0 after the coordinator released the machine (load 11); reviewed tree `c667fd7a12df28c273956efe516b10610f697a49`.

## Dependencies Added

None.

## Developer Notes

- Import matching by last path element can run one extra `go test` for an unrelated package with the same last element; a missed match would silently lock a table test without its cases.
- Running the whole `lock*.test.ts` set together with the Go tests on a loaded machine can hit a vitest worker fetch timeout; the file passes when run alone.
