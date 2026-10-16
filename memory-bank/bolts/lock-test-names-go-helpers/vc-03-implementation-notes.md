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

## Round 1 fixes

Findings: `f-4c9397a295ec`, `f-712fe5aa3cd7`, `f-5280d89c61fc`, `f-0344c63c053f`.

Files changed: `integrations/specsmd/src/gate/tests/go-subtests.ts` only (`lock.ts` unchanged).

Decisions:

- Helper directories: the directory of any Go file with a helper call, `_test.go` or not, is a helper directory, so
  its own `_test.go` files are widened. The importer match by last path element stays for non-test files.
- Entry-point naming: `Test`, `Benchmark`, `Fuzz` and `Example` name an entry point only when the prefix is the whole
  name or the next character is not a lower-case letter, as `go test` decides. `FuzzyCases` is an ordinary function.
- Owner ranges: `scanGoRuns` takes an optional `testFile` flag (default true, so `scanGoRuns(content)` and
  `findDynamicRuns(content)` keep `_test.go` semantics). With `testFile` false no ranges are built and every dynamic
  call is a helper call. `packageDynamicRuns` passes the flag from the `_test.go` suffix of the file name.
- Import paths: `importPaths` reads the source after comment removal; `blankGo` got an optional `keepStrings`
  parameter so quoted paths survive while comments are blanked.

Conflict: `c-c16b6370b29d` on two earlier tests of `go-helpers.test.ts` (a property with lower-case-continued
Benchmark/Fuzz/Example names, and a benchmark inside the non-test utility file). Resolved `test-wrong` by Egor
Morozov; both tests were amended with unchanged titles and the lock moved to epoch 3. No production change was
needed for the resolution.

Results: the targeted set of 8 Go test files passes (69 of 69), typecheck, lint with zero warnings and prettier
check are clean. No dependencies added.

## Green Gate (round 1 fix)

- `green-1-1`: exit 3, step `test` failed on `test/e2e/oscillation.test.ts` (timeout under load, as in `green-0-1`;
  the run overlapped a green run of another worktree).
- `green-1-2`: exit 0 (run under the shared lock `/tmp/claude-1000/gate-test-scan-each.lock`); reviewed tree
  `47fae2f9efaf775c64a67a483eb8afd88c3ceefe`.
