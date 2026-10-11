---
stage: implement
bolt: lock-test-names-go-subtests
created: 2026-10-11T14:00:00Z
---

# Implementation Notes - lock-test-names

## Summary

For the go profile (`report_format: go-test-json`), `createLock` now records the subtest names that `go test -json`
reports for test functions that call `t.Run` with a non-literal name. When the names cannot be obtained, the file
keeps the static scan names with `names_source: scan`, `unresolved_titles` equal to its dynamic call count, and a
warning. The locked tests of the bolt, the lock tests and the name tests pass.

## Files Changed

- [x] `integrations/specsmd/src/gate/tests/go-subtests.ts` - stub replaced; `findDynamicRuns` (own Go lexer that
  blanks comments and string/rune contents, finds top-level `Test*` functions by brace matching, counts `<ident>.Run(`
  calls with at least two arguments whose first argument is not one string literal; see Round 1 fixes) and `goSubtestNames` (groups files by package
  directory, one `commands.test_selected` run per directory through `runTestCommand`, never throws). The local
  `NotImplementedError` class is removed.
- [x] `integrations/specsmd/src/gate/tests/lock.ts` - new private function `applyGoSubtestNames`, called in
  `createLock` after `snapshotTestFiles` only when the report format is `go-test-json`. `snapshotTestFiles`, the
  vitest path, types and schemas are unchanged.

## Decisions

- **One run per package directory**: the regex is `^(?:A|B)$` of the dynamic functions of all files of the directory;
  packages is `./<dir>` or `.`. Outcomes are then split per file.
- **Failure definition**: `commands.test_selected` is null, the command cannot start (`ConfigError` is caught), the
  run times out, there is no readable report, a scope has a setup failure (build or import), or a dynamic function of
  the file has no reported event. A non-zero exit caused by failing tests is not a failure.
- **Names of a file**: sorted unique reported names equal to a dynamic function or starting with `<function>/`.
- **Name set in the lock**: scan names whose top-level function (part before the first `/`) is not a dynamic function,
  united with the reported names; sorted, unique.
- **Dynamic file**: a file takes part only if `findDynamicRuns` lists at least one function. Round 0 behaviour:
  dynamic calls outside `Test*` functions were counted in `calls` without triggering a run; since round 1 such a
  call makes every test function of the file dynamic, so the run is triggered (see "Round 1 fixes").
- **Config for the runner**: `runTestCommand` reads only the report format of the profile, so a config object with
  `profile_config` alone is passed.

## Round 1 fixes

Only `integrations/specsmd/src/gate/tests/go-subtests.ts` changed; `lock.ts` is unchanged in this round.

- **Dynamic call**: a `<ident>.Run(` call is dynamic when its argument list has at least two top-level arguments
  (commas at bracket depth 1; a trailing comma without a second argument does not count) and the first argument is
  not exactly one string literal. `"case "+tc.name` and `fmt.Sprintf(...)` are dynamic; `"name"`, `cmd.Run()` and
  `srv.Run(ctx)` are not.
- **Test functions**: only `func TestX(<name> *testing.T)`; `TestMain(m *testing.M)` is excluded.
- **Helpers**: a dynamic call outside every test function makes every test function of the file a dynamic function;
  `calls` still counts the call once.
- **Aborted runs**: `ok: false` with a reason when a package scope is flagged `panicked` or `timedOut`, or when a
  test is `unfinished`, or when the output of any reported test contains a line starting with `panic: `. The last
  check is extra to the scope check: `go test -json` attributes the panic text to the running test, not to the
  package scope, so scope flags alone miss a panic inside a subtest. The file then falls back to the scan with
  `unresolved_titles` equal to its dynamic call count.

## Deviations

None.

## Conflicts Raised

- `c-f9119d01157d` (round 1): warning assertions versus the retained `commands.list` warning; resolved as
  `test-wrong`.

## Green Gate

- Last green report: not run in this attempt (the orchestrator runs the gate).
- Attempts in this round: 0

## Delegated Decisions

- CP-A and CP-B approved by Egor Morozov under delegated full automation (recommended option).
- Round 1 escalation `decision-needed` resolved by Egor Morozov with one extra round.
- Finding `f-df57836e4436` (low) deferred.
- Conflict `c-f9119d01157d` resolved as `test-wrong` by Egor Morozov: five warning assertions of
  `lock-go-subtests-round1.test.ts` now only require the absence of the Go subtest scan warning; the existing
  `commands.list is not configured` warning stays; locked in epoch 3.
- red-0-1 passed 21/21 (16 not-implemented, 5 assertion); lock epoch 1.

## Dependencies Added

None.

## Developer Notes

- Tests that run `go` skip when the toolchain is absent; then the go branch is exercised only by the fallback tests.
- The existing `commands.list is not configured` warning of the go profile is unchanged.
