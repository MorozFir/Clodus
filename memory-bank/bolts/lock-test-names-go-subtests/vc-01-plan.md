---
stage: plan
bolt: lock-test-names-go-subtests
created: 2026-10-11T13:10:00Z
---

# Plan - lock-test-names-go-subtests

## Objective

For the go profile (`report_format: go-test-json`), `aidlc-gate lock` records the names `go test -json` reports for
subtests created with a non-literal `t.Run` name (table-driven tests), so that `TestX/<case_name>` ids are covered by
the stability step. When the names cannot be obtained, the file keeps the static scan with `names_source: scan` and
`unresolved_titles` counting its dynamic `t.Run` calls. Files with literal `t.Run` names only are unchanged.
Story: go-dynamic-subtest-names (FR-2).

## Criteria

### go-dynamic-subtest-names

- `go-dynamic-subtest-names#AC-1`: **Given** a Go test file with `for _, tc := range cases { t.Run(tc.name, func(t *testing.T) { ... }) }`, **When** `lock` runs for the go profile, **Then** the locked names contain `TestX/<case_name>` for every case, spaces replaced by `_`, matching `go test -json` output
- `go-dynamic-subtest-names#AC-2`: **Given** the subtest names cannot be obtained (package does not build, run fails), **When** `lock` runs, **Then** the file falls back to `names_source: scan` with `unresolved_titles` counting the dynamic `t.Run` calls
- `go-dynamic-subtest-names#AC-3`: **Given** literal `t.Run("name", ...)` calls only, **When** `lock` runs, **Then** names are unchanged compared with the static scanner
- `go-dynamic-subtest-names#EC-1`: Nested dynamic `t.Run` inside a literal `t.Run` -> full path `TestX/literal/<case>`

## Decisions of the Plan

1. **Source of the subtest names** (technical note of the story: run or latest red/green report): a `go test -json`
   run. The red report records only the classifications of planned ids, not every reported name, and a green report
   does not exist when epoch 1 is written; a run is available at every epoch. Verified on go 1.27.2: a table-driven
   test that fails still reports `run` events for every subtest (`TestX/case_one`, `TestX/lit/case_one`), so the red
   state of the tests does not prevent the listing.
2. **Command**: the profile command `commands.test_selected` (`{regex}`, `{packages}`), so the project's flags (build
   tags, `-race`) apply; `{regex}` = `^(?:TestA|TestB)$` of the top-level functions of the package that contain a
   dynamic `t.Run`, `{packages}` = `./<dir>` (`.` for the root). One run per package directory, cwd = work tree root,
   argument array, configured command timeout. `test_selected: null` -> fallback with a reason naming
   `commands.test_selected`.
3. **"Cannot be obtained"**: the command cannot start, times out, writes no readable report, the package reports a
   build failure (`FailedBuild` / setup failure), or a dynamic function of the file has no reported event. A non-zero
   exit caused by failing tests is not a failure: the names are taken from the events. The fallback is per file.
4. **Name set of a resolved file**: static scan names whose top-level function has no dynamic `t.Run`, united with all
   reported names of the dynamic functions (`TestX` and every `TestX/...`); sorted, unique; `names_source: runner`,
   `unresolved_titles: 0`. Hash, assertions and skip markers stay from the file content.
5. **Dynamic call**: a `<ident>.Run(` call in Go code (comments and strings ignored) whose first argument does not
   start with a string literal (`"` or `` ` ``). The count lives in the new module `go-subtests.ts`, because the
   static scanner `test-scan.ts` is outside the owned paths of this bolt.
6. **Where**: a go-only branch in `createLock` after `snapshotTestFiles`; `snapshotTestFiles`, the vitest path and
   `list-tests.ts` are unchanged. The existing `commands.list is not configured` warning of the go profile stays.

## Scope

Profile: `ts` (the gate profile of this repository; the go profile is exercised through fixtures and `makeProfile`).

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default)
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`,
  `integrations/specsmd/**/test-helpers.*`, `integrations/specsmd/test/**`, `integrations/specsmd/vitest.config.*`)
- `stub_files` (snapshotted at init): `integrations/specsmd/src/gate/tests/go-subtests.ts` (new module)
- Production files changed in stage 3: `src/gate/tests/go-subtests.ts` (new), `src/gate/tests/lock.ts` (go branch of
  `createLock` only). No change to types, schemas or `verification.yaml`: `names_source` and `unresolved_titles`
  already exist.

### Public interfaces (contract for the test author and the implementer)

1. `go-subtests.ts` (new)
   - `export interface GoDynamicRuns { readonly functions: readonly string[]; readonly calls: number }`
   - `export function findDynamicRuns(content: string): GoDynamicRuns` - `functions`: sorted unique names of the
     top-level `func TestX(t *testing.T)` functions whose body contains at least one dynamic `t.Run` (at any nesting
     depth); `calls`: number of dynamic `t.Run` calls in the file. Comments and string contents are ignored.
   - `export type GoSubtestOutcome = { readonly ok: true; readonly names: readonly string[] } | { readonly ok: false; readonly reason: string }`
   - `export async function goSubtestNames(options: { cwd: string; profile: ProfileConfig; files: ReadonlyMap<string, string>; timeoutMs?: number }): Promise<Map<string, GoSubtestOutcome>>` -
     `files`: repository-relative `_test.go` path -> content. Returns one outcome per input file that has dynamic
     runs (files without dynamic runs are absent). `names`: sorted unique reported names of the dynamic functions of
     the file. Runs `commands.test_selected` once per package directory. Never throws: a command that cannot start,
     a timeout, an unreadable report, a build failure or an unreported dynamic function give `ok: false` with a reason.
2. `lock.ts` - `createLock` for a profile with `report_format: go-test-json`: every scanned `_test.go` file with
   dynamic runs gets the names of decision 4 and `names_source: runner`; on `ok: false` it keeps the scan names,
   `names_source: scan`, `unresolved_titles` = `calls`, and `onWarning` receives `<file>: Go subtest names come from
   the static scan: <reason>`. Literal-only Go files and the vitest profile are unchanged.

## Planned Traceability

Test files (new, owned by the test author):

- `integrations/specsmd/src/gate/tests/go-subtests.test.ts` (`findDynamicRuns`, `goSubtestNames`)
- `integrations/specsmd/src/gate/tests/lock-go-subtests.test.ts` (`createLock` with a go profile on a temporary
  repository built from the fixtures)
- fixtures under `integrations/specsmd/testdata/go-subtests/` (`go.mod`, table-driven, nested, literal-only and
  non-building test files). `testdata/` paths are not scanned by the lock and are ignored by `./...`, so tests copy
  the fixtures into a temporary repository. Tests that run `go` skip with a reason when `go` is not installed.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `go-dynamic-subtest-names#AC-1` | lock-go-subtests.test.ts :: table-driven subtests are locked with the names of a go test -json run; go-subtests.test.ts :: goSubtestNames returns the reported names of the dynamic functions | case names with spaces; expected names read from an independent `go test -json` run of the fixture |
| `go-dynamic-subtest-names#AC-2` | lock-go-subtests.test.ts :: a package that does not build falls back to scan with the dynamic call count; lock-go-subtests.test.ts :: a run that cannot start or times out falls back to scan with a warning; go-subtests.test.ts :: findDynamicRuns counts dynamic calls | non-building fixture; fake command; timeout |
| `go-dynamic-subtest-names#AC-3` | lock-go-subtests.test.ts :: a file with literal t.Run names only keeps the static scan names; go-subtests.test.ts :: literal-only content has no dynamic runs | no `go` run for literal-only files |
| `go-dynamic-subtest-names#EC-1` | lock-go-subtests.test.ts :: a dynamic t.Run inside a literal t.Run is locked with the full path | `TestX/literal/<case>` |

The test author sets the final titles; test ids follow `<repo-relative file>::<titles joined with " > ">`.

## Approved Deviations

- 2026-10-11, round 1 escalation `decision-needed` (approved by Egor Morozov under delegated full automation,
  recommended option): one extra round granted; all seven confirmed medium findings are fixed in it.
  - `f-9030ed8157fb`, `f-bc940728e776` (decision): decision 5 is replaced. A `t.Run` call is dynamic when its first
    argument is not exactly one string literal followed by `,` (story wording "non-literal `t.Run` name"); so
    `t.Run("case "+tc.name, ...)` is dynamic.
  - `f-4ae4bfc717fb`: only `.Run(` calls with at least two arguments (name, function) are considered; `cmd.Run()`,
    `srv.Run(ctx)` are not `t.Run` calls.
  - `f-9d1ae9ef1350`: test functions are `func TestX(<name> *testing.T)` only; `TestMain(m *testing.M)` is not one.
  - `f-3cabca02f04c`: a dynamic call outside every top-level test function (helper) makes every test function of the
    file a dynamic function, so the run lists the names the helper creates.
  - `f-1a5820b0dcd4`, `f-b7a67b7878c6` (load-bearing): a run whose package scope panicked or timed out is "cannot be
    obtained" (decision 3), so the file falls back to the scan.
  - `f-df57836e4436` (low): deferred, follow-up in lock-test-names-unreported-signal (same disposition as
    `f-4a06f5de2467` of lock-test-names-runner-list).

## Properties

- `go-dynamic-subtest-names#AC-2`: For any Go test function body with `n` dynamic and `m` literal `t.Run` calls,
  `findDynamicRuns` SHALL return `calls = n` and list the function exactly when `n > 0`.

Property tests start with a plain example check before `fc.assert`.

## Manual Criteria

None.

## Security Surface

- Entry points: `aidlc-gate lock` (CLI); `commands.test_selected` from `memory-bank/verification.yaml` / `bolt.md`
  override; Go test file contents; the NDJSON written by `go test -json`.
- Trust boundaries: Go test files and the `go test` output are repository-controlled and parsed as untrusted text.
- Sinks: subprocess execution (argument array through the existing runners, no shell, configured timeout); `{regex}`
  built only from `Test\w*` identifiers; `{packages}` built from repository-relative paths with a `./` prefix, so a
  directory name cannot become a flag; names copied into the lock and later into `-run` regexes of `test_selected`
  (escaped by `selectionFor`).

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `ts` | explicit; the gate profile of this repository |
| `stub_files` | `go-subtests.ts` | required before init (snapshotted) |

## Prior Decisions

- `memory-bank/standards/decision-index.md`: not present; none.
- Bolt lock-test-names-runner-list: `names_source`/`unresolved_titles` fields, reader defaults, source-aware additive
  check, unchanged-hash rule; this bolt only fills them for Go files.
- Constraint of the coordinator: verifiers and refuters run one at a time (low memory).

## Delegated Decisions

- CP-A approved by Egor Morozov (delegated full automation, recommended option: approve).
