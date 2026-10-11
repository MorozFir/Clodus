---
stage: plan
bolt: lock-test-names-go-helpers
created: 2026-10-11T14:45:00Z
---

# Plan - lock-test-names-go-helpers

## Objective

Fix the four findings deferred by bolt `lock-test-names-go-subtests` (carried findings `f-40a106b8c693`,
`f-d17a9d7b82e5`, `f-de18b832064f`, `f-df57836e4436`) in the Go branch of `aidlc-gate lock`: dynamic `t.Run` calls
are detected per package (helpers in other `_test.go` files and in test utility packages), `Benchmark*`, `Fuzz*` and
`Example*` functions bound their own ranges, a dynamic test function reported without any subtest is "names not
obtained", and a runner-to-scan transition of a changed locked Go file fails closed like the JavaScript rule of bolt
`lock-test-names-unreported-signal`. Story: go-subtest-owner-ranges (FR-2).

## Criteria

### go-subtest-owner-ranges

- `go-subtest-owner-ranges#AC-1`: **Given** a table test whose dynamic `t.Run` lives in a helper of another `_test.go` file or a test utility package, **When** `lock` runs for the go profile, **Then** the test's subtest names come from the runner, or the file falls back to `names_source: scan` with the test counted in `unresolved_titles`; it is never silently locked without its cases (f-40a106b8c693)
- `go-subtest-owner-ranges#AC-2`: **Given** a file with literal-only tests and a benchmark, fuzz or example function that calls `b.Run`/`f.Run` with a dynamic name, **When** `lock` runs, **Then** the test functions are not marked dynamic and no extra `go test` run is made for them (f-d17a9d7b82e5)
- `go-subtest-owner-ranges#AC-3`: **Given** a dynamic Go test function that the run reports without any subtest (it fails before its table loop), **When** `lock` runs, **Then** its names are treated as not obtained: scan fallback with `unresolved_titles`, or names re-read from the latest green report (f-de18b832064f)
- `go-subtest-owner-ranges#AC-4`: **Given** a changed locked Go file that moves from `runner` to `scan` because of a transient run failure, **When** the additive check runs, **Then** the behaviour matches the JavaScript rule of bolt `lock-test-names-unreported-signal` (fail closed, cleared by an amendment) (f-df57836e4436)
- `go-subtest-owner-ranges#EC-1`: Helper with a dynamic `t.Run` called from two test functions -> both functions treated as dynamic
- `go-subtest-owner-ranges#EC-2`: Go not installed -> tests skip with a reason, as in `go-dynamic-subtest-names`

## Decisions of the Plan

1. **Owner ranges** (technical note, f-d17a9d7b82e5): ranges are built for `func TestX(<name> *testing.T)` (test
   functions, as before) and for every top-level `func Benchmark*`, `func Fuzz*` and `func Example*`. A dynamic
   `.Run(` call inside a `Benchmark*`/`Fuzz*`/`Example*` range is ignored: not counted in `calls`, not a helper call.
   `go test -run <Test regex>` never executes these functions and they create no locked ids. A dynamic call outside
   every range is a helper call, as before.
2. **Package scope** (f-40a106b8c693, EC-1): `go test` compiles all `_test.go` files of a directory together, so a
   helper call in any `_test.go` file of a directory makes every test function of every `_test.go` file of that
   directory dynamic (the in-file rule of `lock-test-names-go-subtests` widened to the directory). The run then
   reports the names the helper creates, wherever it is called from.
3. **Test utility packages** (f-40a106b8c693): a locked Go file that is not a `_test.go` file (profile test globs
   `**/testutil/**`, `**/testhelpers/**`) with a dynamic `.Run(` call outside `Benchmark*`/`Fuzz*`/`Example*` makes
   its directory a dynamic helper package. A `_test.go` file that imports a package whose import path ends with the
   last element of that directory (`.../testutil` for `pkg/testutil`) gets all its test functions dynamic. The match
   by last element over-approximates on purpose: a wrong match costs one more run, a missed match is the silent loss
   the finding describes. The story allows "reported as unresolved instead of resolved"; this plan resolves them
   through the run and falls back as in decision 5.
4. **Count of a widened function**: `calls` of a file = its own dynamic calls inside test functions and helpers + 1
   for each test function made dynamic only by decisions 2 or 3 (a widened function with no own dynamic call). So a
   fallback always has `unresolved_titles > 0` for a file with widened functions ("the test counted in
   `unresolved_titles`").
5. **Not obtained** (f-de18b832064f): a dynamic function of a file whose reported event has status `failed` or
   `skipped` and that has no reported subtest (`TestX/...`) makes the outcome of the file `ok: false` with reason
   `<TestX> reported no subtests`. A dynamic function that passed without subtests (empty table) is `ok: true` with
   the name `TestX` only. The story's alternative "names re-read from the latest green report" is not taken: a green
   report does not exist at epoch 1, and the scan fallback is already the documented behaviour of a failed run.
6. **Additive check** (f-df57836e4436): the source-aware additive check of bolt `lock-test-names-unreported-signal`
   (`additiveViolations` in `lock.ts`) already refuses a changed file whose source moves from `runner` to `scan` and
   lets an amendment covering the file clear it; an unchanged file is not compared (unchanged-hash rule). It applies to
   Go files because the Go branch writes `names_source` before the check. No code change is planned for this
   criterion; its tests prove the rule for a Go file that reaches `runner` through the package rules of decisions
   2-3 (so the tests fail before implementation).
7. **Where**: `go-subtests.ts` (detection, package rules, outcome) and the go branch of `createLock` in `lock.ts`
   (`applyGoSubtestNames` passes every locked Go file - `_test.go` and helper `.go` - and takes `calls` from the
   package-level result). `test-scan.ts`, `config.ts` and the non-Go part of `lock.ts` are owned by the parallel
   bolt `lock-test-names-skip-markers` and are not changed.

## Scope

Profile: `ts` (the gate profile of this repository; the go profile is exercised through fixtures and `makeProfile`).

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default)
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`,
  `integrations/specsmd/**/test-helpers.*`, `integrations/specsmd/test/**`, `integrations/specsmd/vitest.config.*`)
- `stub_files` (snapshotted at init): `integrations/specsmd/src/gate/tests/go-subtests.ts` (the test author adds the
  new export as a stub throwing `NotImplementedError`)
- Production files changed in stage 3: `src/gate/tests/go-subtests.ts`, `src/gate/tests/lock.ts` (go branch
  `applyGoSubtestNames` only). No change to types, schemas, `config.ts`, `test-scan.ts` or `verification.yaml`.

### Public interfaces (contract for the test author and the implementer)

1. `go-subtests.ts`
   - `findDynamicRuns(content: string): GoDynamicRuns` - unchanged signature and shape (`functions`, `calls`);
     calls inside `Benchmark*`, `Fuzz*`, `Example*` functions are ignored (decision 1). The in-file helper rule stays.
   - new `export interface GoFileRuns extends GoDynamicRuns { readonly tests: readonly string[]; readonly helper: boolean }`
     and new `export function scanGoRuns(content: string): GoFileRuns` - the result of `findDynamicRuns` plus `tests`
     (sorted unique names of all test functions of the file) and `helper` (a dynamic call outside every owner range).
   - new `export function packageDynamicRuns(files: ReadonlyMap<string, string>): Map<string, GoFileRuns>` -
     `files`: repository-relative Go file path -> content (`_test.go` and other `.go` files). Returns one entry per
     `_test.go` file whose `functions` are non-empty after decisions 2-4; `functions` sorted unique; `calls` by
     decision 4; `tests` and `helper` as for the file alone. Non-`_test.go` files never appear in the result.
   - `NotImplementedError` - exported sentinel class used by the stubs.
   - `goSubtestNames(options)` - unchanged signature; `files` may contain every Go file of the lock; the dynamic
     functions come from `packageDynamicRuns`; one outcome per `_test.go` file with dynamic functions; decision 5
     applies. Never throws.
2. `lock.ts` - `createLock` for a profile with `report_format: go-test-json`: every locked `.go` file is passed to
   `goSubtestNames`; a resolved file gets the names of decision 4 of `lock-test-names-go-subtests` and
   `names_source: runner`; a fallback keeps the scan names, `names_source: scan`, `unresolved_titles` = `calls` of
   `packageDynamicRuns`, and warns `<file>: Go subtest names come from the static scan: <reason>`. Literal-only Go
   files (with or without dynamic benchmark/fuzz/example runs) are unchanged and cause no run.

## Planned Traceability

Test files (new, owned by the test author):

- `integrations/specsmd/src/gate/tests/go-helpers.test.ts` (`findDynamicRuns` owner ranges, `packageDynamicRuns`,
  `goSubtestNames` outcome for functions without subtests)
- `integrations/specsmd/src/gate/tests/lock-go-helpers.test.ts` (`createLock` with a go profile on a temporary
  repository built from the fixtures, epochs 1 and 2)
- fixtures under `integrations/specsmd/testdata/go-subtests/` (new subdirectories, e.g. `helpers/` with a helper in a
  second `_test.go` file, `utilpkg/` with a `testutil` package and an importing test, `bench/` with literal tests and a
  dynamic `b.Run`, `early/` with a table test that fails before its loop). Existing fixtures are not changed.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `go-subtest-owner-ranges#AC-1` | lock-go-helpers.test.ts :: a table helper in another _test.go file gives runner names; a helper in a testutil package gives runner names; a helper-only package that cannot be run falls back to scan with the widened test counted; go-helpers.test.ts :: packageDynamicRuns widens the directory / the importing file | names compared with an independent `go test -json` run |
| `go-subtest-owner-ranges#AC-2` | lock-go-helpers.test.ts :: literal tests with a dynamic b.Run/f.Run keep the static scan names and make no run (test_selected null or recording command, no warning); go-helpers.test.ts :: findDynamicRuns ignores Benchmark, Fuzz and Example ranges | |
| `go-subtest-owner-ranges#AC-3` | lock-go-helpers.test.ts :: a dynamic test that fails before its loop falls back to scan with unresolved_titles; go-helpers.test.ts :: goSubtestNames treats a failed or skipped dynamic function without subtests as not obtained; a passing one without subtests is resolved | |
| `go-subtest-owner-ranges#AC-4` | lock-go-helpers.test.ts :: a changed Go file that moves from runner to scan is refused; the same transition is accepted with an amendment covering the file; an unchanged Go file moving to scan is not refused | epoch 1 reaches runner through the package rule |
| `go-subtest-owner-ranges#EC-1` | lock-go-helpers.test.ts :: a helper called from two test functions locks the names of both; go-helpers.test.ts :: packageDynamicRuns lists both functions | |
| `go-subtest-owner-ranges#EC-2` | every test that runs `go` uses `it.skipIf(!HAS_GO)` | covered by the skip guard; listed with the go tests |

The test author sets the final titles; test ids follow `<repo-relative file>::<titles joined with " > ">`.

## Approved Deviations

- 2026-10-11, round 1 escalation `decision-needed` (approved by Egor Morozov under delegated full automation,
  recommended options):
  - `f-68f65c17f663` (info, decision): accepted. A widened function that fails without subtests makes the whole file
    fall back to the scan with `unresolved_titles` and a warning (decision 5); fail-safe, names are never dropped
    silently, and the lock does not model mixed runner/scan names in one file.
  - `f-26d1db88a0fb` (info, decision): deferred to `lock-test-names-docs` - document that test utility packages are
    detected only when they match the go profile `test_globs`.
  - Resume without an extra round; decision `fix` (round 2) for the confirmed findings:
    - `f-4c9397a295ec`, `f-712fe5aa3cd7` (medium, load-bearing `ac-not-met`): decision 3 is widened - the directory
      of a non-`_test.go` file with a helper call is a helper directory too, so the `_test.go` files of the utility
      package itself are widened like importers.
    - `f-5280d89c61fc` (low, fixed in the same round): decision 1 is narrowed to the `go test` naming rule - a
      `Benchmark`/`Fuzz`/`Example`/`Test` prefix names a benchmark, fuzz target, example or test only when the next
      character is not a lower-case letter (`FuzzyCases` is an ordinary function); owner ranges apply in `_test.go`
      files only, in other Go files every dynamic call is a helper call.
    - `f-0344c63c053f` (low, fixed in the same round): import paths are read from source with comments removed.
  - Conflict `c-c16b6370b29d` (raised in the fix round, `go-subtest-owner-ranges#AC-2`): resolved `test-wrong`. The
    property of `go-helpers.test.ts` generated `Benchmarkabc`-style names and the utility-package test placed a
    `Benchmark*` range in a non-`_test.go` file; both contradict the naming and `_test.go`-only range rules approved
    for `f-5280d89c61fc` (and the locked round-1 test for an `Example*` helper in a utility file). The two tests are
    amended with unchanged titles: valid entry-point names in the property, the benchmark moved to a `_test.go` file
    of the utility package.

## Properties

- `go-subtest-owner-ranges#AC-2`: For any Go file content with literal-only `t.Run` calls in test functions and any
  number of dynamic `.Run` calls inside `Benchmark*`/`Fuzz*`/`Example*` functions, `findDynamicRuns` SHALL return
  `functions = []` and `calls = 0`.

Property tests start with a plain example check before `fc.assert`.

## Manual Criteria

None.

## Security Surface

- Entry points: `aidlc-gate lock` (CLI); `commands.test_selected` from `memory-bank/verification.yaml` / `bolt.md`
  override; Go file contents (test files and test utility packages); the NDJSON written by `go test -json`.
- Trust boundaries: Go files and `go test` output are repository-controlled and parsed as untrusted text; import
  paths are only compared as strings, never resolved or executed.
- Sinks: subprocess execution (argument array through the existing runner, no shell, configured timeout); `{regex}`
  built only from `Test\w*` identifiers; `{packages}` built from repository-relative directories with a `./` prefix.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `ts` | explicit; the gate profile of this repository |
| `stub_files` | `go-subtests.ts` | required before init (snapshotted) |

## Prior Decisions

- `memory-bank/standards/decision-index.md`: not present; none.
- Bolt lock-test-names-go-subtests: decisions 1-6 and its approved deviations (dynamic call = first argument not a
  lone string literal, two or more arguments, `*testing.T` only, in-file helper rule, panic/timeout = not obtained).
- Bolt lock-test-names-unreported-signal: runner-to-scan on a changed file fails closed, cleared by an amendment.
- Constraint of the coordinator: verifiers and refuters run one at a time (low memory).

## Delegated Decisions

- CP-A approved by Egor Morozov (delegated full automation, recommended option: approve).
- 2026-10-11, test authoring (orchestrator, within the approved plan): `GoDynamicRuns` keeps its shape and the new
  fields move to `GoFileRuns` / `scanGoRuns`, because the locked tests of `lock-test-names-go-subtests` compare
  `findDynamicRuns` results with `toEqual({ functions, calls })`; extending that shape would break them.
