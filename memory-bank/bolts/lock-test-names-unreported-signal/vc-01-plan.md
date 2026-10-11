---
stage: plan
bolt: lock-test-names-unreported-signal
created: 2026-10-11T13:10:00Z
---

# Plan - lock-test-names

## Objective

The stability step of the green gate reports locked tests that no rerun reports as `unreported_tests` (reason
`not-in-report`, with the `names_source` of the lock entry) instead of `flaky_tests`, and fails with a message that
names them and suggests re-locking or an amendment (story unreported-locked-tests-signal, FR-4). The bolt also fixes
the five findings carried from bolt lock-test-names-runner-list (scope approved by Egor Morozov, see "Approved
Deviations").

## Criteria

### unreported-locked-tests-signal

- `unreported-locked-tests-signal#AC-1`: **Given** a locked id that no stability rerun reports, **When** `green` runs, **Then** the report lists it under `unreported_tests` with reason `not-in-report` and its `names_source`, and not under `flaky_tests`
- `unreported-locked-tests-signal#AC-2`: **Given** unreported ids, **When** the stability step ends, **Then** it fails with a message that names the ids and suggests re-locking or an amendment through the conflict command
- `unreported-locked-tests-signal#AC-3`: **Given** a locked test that runs and fails in one of three reruns, **When** `green` runs, **Then** it is listed under `flaky_tests` as today
- `unreported-locked-tests-signal#AC-4`: **Given** the green report, **When** it is validated, **Then** `gate-report.schema.json` accepts `unreported_tests` and older reports without it
- `unreported-locked-tests-signal#EC-1`: The rerun produced no report at all -> existing behaviour: all ids flaky, problem recorded

### Carried findings (from bolt lock-test-names-runner-list)

- `carried-f-4a06f5de2467#AC-1`: **Given** a previous epoch with `names_source: runner` for a locked file whose content changed, and a new lock in which that file falls back to `scan` (list command failed or timed out), **When** `lock` runs the additive check, **Then** the lock is refused with a violation naming the file and the runner->scan transition, unless an approved amendment covers the file; an unchanged file keeps today's warning only
- `carried-f-e4234643ed2a#AC-1`: **Given** both epochs with `names_source: runner` for a changed file and a locked name that the new runner list omits while the static scan of the new content records that name on a conditionally skipped call (`it|test.skipIf(cond)(title, ...)` / `.runIf(cond)(...)`, or inside a `describe|suite.skipIf/runIf` block), **When** the additive check runs, **Then** no "test removed" violation is reported for that name (refined 2026-10-11, decision on f-acb392c9069d / f-894b09797380, see "Checkpoint Decisions")
- `carried-f-e4234643ed2a#AC-2`: **Given** both epochs with `names_source: runner` for a changed file and a locked test deleted from the file (absent from both the runner list and the static scan), **When** the additive check runs, **Then** the "test removed" violation is reported as today
- `carried-f-e4234643ed2a#AC-3`: **Given** both epochs with `names_source: runner` for a changed file and a locked name that the new runner list omits while its call stays in the new content without a conditional skip (moved into dead code or an uncalled function), **When** the additive check runs, **Then** the "test removed" violation is reported (added 2026-10-11, finding f-894b09797380)
- `carried-f-295197454861#AC-1`: **Given** a statically scanned file with `describe.each(table)(titleExpr, () => { it("a", ...) })` (or `suite.each`) whose title is not a literal, **When** it is scanned, **Then** the nested test is recorded as `titleExpr > a` (the title expression as written), and `unresolved_titles` still counts the call once
- `carried-f-b2ff9320ab87#AC-1`: **Given** a lock whose list command failed with a multi-line output tail, **When** `aidlc-gate lock` prints its text result, **Then** every warning is exactly one text line starting with `warning: `, and the `warnings` array of the JSON result holds the same messages as single lines

Finding `f-9fb43464e3be` is the edge-case duplicate of `f-295197454861` (same location and fix) and is covered by
`carried-f-295197454861#AC-1`.

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default)
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`,
  `integrations/specsmd/**/test-helpers.*`, `integrations/specsmd/test/**`, `integrations/specsmd/vitest.config.*`)
- `stub_files` (snapshotted at init): `integrations/specsmd/src/gate/tests/types.ts` (new optional `GateReport` field
  and entry type; no logic)
- Production files changed in stage 3:
  - `src/gate/tests/green.ts` (stability step) - owned
  - `src/schema/gate-report.schema.json` - owned
  - `src/gate/tests/types.ts`, `src/gate/tests/gate-report.ts` - needed by the story (type and writer validation)
  - `src/gate/tests/lock.ts` (`additiveViolations` / `createLock` / `snapshotTestFiles` only, not the go branch),
    `src/gate/tests/test-scan.ts` (`jsTests`), `src/gate/tests/list-tests.ts` (`withOutput`),
    `src/gate/loop/commands-gates.ts` (`runLock` warning lines) - carried findings

### Public interfaces (contract for the test author and the implementer)

1. `types.ts`
   - `export interface UnreportedTest { readonly test: string; readonly reason: "not-in-report"; readonly names_source: NamesSource; }`
   - `GateReport` gains `readonly unreported_tests?: readonly UnreportedTest[]` (written by the green gate only when the
     stability step ran; sorted by `test`).
2. `green.ts` stability step (ids = changed locked tests, each with the `names_source` of its lock entry via
   `namesSourceOf`):
   - Each rerun is classified as today. An id is **unreported** when at least one rerun produced a report and every
     rerun that produced a report classified it `missing`. Unreported ids are not added to `flaky_tests`.
   - An id is **flaky** when it is not unreported and some rerun classified it other than `passed`, or a rerun
     produced no report. A rerun without a report adds every non-unreported id to `flaky_tests` and records a problem
     naming the run (`stability rerun <n> produced no test report`). When no rerun produced a report, all ids are flaky
     (EC-1) and `unreported_tests` is empty.
   - `unreported_tests` and `flaky_tests` are written whenever the stability step ran with ids (empty arrays allowed).
   - The step fails when either list is non-empty. With unreported ids it records a problem:
     `stability: locked tests not reported by the runner: <id>, <id>; re-lock the test names or amend them through
     aidlc-gate conflict` (ids sorted). Stability `detail` gains `unreported: <count>`.
   - The `aidlc-gate green` failure line already joins `problems`, so the message reaches the CLI output.
3. `gate-report.ts`: `unreported_tests` is an allowed key; each entry is an object with exactly `test` (string),
   `reason` (`not-in-report`) and `names_source` (`runner|scan`). Reports without the key stay valid.
4. `gate-report.schema.json`: optional `unreported_tests` array of such objects (`additionalProperties: false`).
5. `lock.ts`:
   - Additive check: for a file whose sha256 changed and whose source is `runner` in the previous epoch and `scan` in
     the new one, a violation `<path>: names source changed from runner to scan on a changed file; test names cannot
     be compared` (the amendment filter applies as for every violation). Unchanged files keep the warning.
   - For `runner` -> `runner` on a changed file, a previous name counts as removed only when it is absent from the new
     runner names and from the static-scan names of the new content. The scan names are available to the check
     without being written to the lock file (lock format unchanged).
6. `test-scan.ts` `jsTests`: an `.each` suite call with a non-literal title pushes a suite node named by the title
   argument source text (trimmed, up to the first top-level comma); the `unresolved_titles` count is unchanged.
7. `list-tests.ts` / `commands-gates.ts`: a warning message never contains a line break (output tail lines joined on
   one line); the text output has one `warning: ` line per warning.

## Planned Traceability

Test files (new, owned by the test author):

- `integrations/specsmd/src/gate/tests/green-unreported.test.ts` (green gate with fake test commands, as in
  `green.test.ts`)
- `integrations/specsmd/src/gate/tests/gate-report-unreported.test.ts`
- `integrations/specsmd/src/gate/tests/lock-carried.test.ts`
- `integrations/specsmd/src/gate/tests/test-scan-each-suite.test.ts`
- `integrations/specsmd/src/gate/loop/lock-command-warnings.test.ts`

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `unreported-locked-tests-signal#AC-1` | green-unreported.test.ts :: an id absent from every rerun is unreported with reason and names_source, not flaky | runner and scan sources |
| `unreported-locked-tests-signal#AC-2` | green-unreported.test.ts :: stability fails with a problem naming the ids and the re-lock/amend hint | exit 3 |
| `unreported-locked-tests-signal#AC-3` | green-unreported.test.ts :: a test failing in one of three reruns is flaky, not unreported | |
| `unreported-locked-tests-signal#AC-4` | gate-report-unreported.test.ts :: the JSON schema and the writer accept unreported_tests and reports without it; reject a wrong reason | Ajv against `gate-report.schema.json` as in `schema.test.ts` |
| `unreported-locked-tests-signal#EC-1` | green-unreported.test.ts :: reruns without a report make all ids flaky and record a problem | |
| `carried-f-4a06f5de2467#AC-1` | lock-carried.test.ts :: runner to scan on a changed file is refused; covered by an amendment it is accepted; unchanged file only warns | |
| `carried-f-e4234643ed2a#AC-1` | lock-carried.test.ts :: a runner-omitted name still present in the scan is not removed | |
| `carried-f-e4234643ed2a#AC-2` | lock-carried.test.ts :: a deleted runner-listed test is still a violation | |
| `carried-f-295197454861#AC-1` | test-scan-each-suite.test.ts :: describe.each and suite.each with a non-literal title keep the level as written | |
| `carried-f-b2ff9320ab87#AC-1` | lock-command-warnings.test.ts :: a multi-line list failure prints one warning line per warning | CLI run as in `lock-command-names.test.ts` |

The test author sets the final titles; test ids follow `<repo-relative file>::<titles joined with " > ">`.

## Properties

- `unreported-locked-tests-signal#AC-1`: For any set of locked ids and any assignment of rerun outcomes (passed,
  failed, missing per run, at least one report), every id SHALL appear in at most one of `unreported_tests` and
  `flaky_tests`, and in `unreported_tests` exactly when every produced report omits it. (Pure classification; covered
  through the green gate with fake reports or a helper exercised by the same tests.)

Property tests start with a plain example check before `fc.assert`.

## Security Surface

- Entry points: `aidlc-gate green` and `aidlc-gate lock` (CLI); test reports of rerun commands; the list command
  output and its stderr/stdout tail; test file contents read by the static scanner.
- Trust boundaries: test reports and command output come from repository code and are untrusted data; test ids are
  copied into the gate report and the CLI output.
- Sinks: gate report write (canonical JSON, schema-validated); CLI text output (line breaks in messages could forge
  `warning:`/status lines - addressed by `carried-f-b2ff9320ab87#AC-1`); the additive check of the lock, which is the
  integrity control of the oracle (`carried-f-4a06f5de2467#AC-1` closes a fail-open path).

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `ts` | explicit; the default profile |
| `stub_files` | `types.ts` | type contract for the tests; snapshotted at init |

## Prior Decisions

- `memory-bank/standards/decision-index.md`: none for this bolt.
- The configuration snapshotted at `init` contains `commands.list` (ts profile), so this bolt's own lock uses runner
  names.
- Known gate pitfalls (bolt lock-test-names-runner-list): compare locked ids of changed test files with
  `npx vitest list --json` before `green`; prefer literal `describe`/`it` titles.

## Approved Deviations

- 2026-10-11, scope (approved by Egor Morozov through the coordinator, option 1): `types.ts` and `gate-report.ts` are
  changed for the story; the five carried findings are fixed in this bolt with edits in `lock.ts` (additive check and
  snapshot only, not the go branch owned by bolt lock-test-names-go-subtests), `test-scan.ts`, `list-tests.ts` and
  `loop/commands-gates.ts`. A small conflict in `lock.ts` at the topic merge is accepted.

## Checkpoint Decisions

- CP-A: approved by Egor Morozov (delegated full-automation policy, recommended option "Approve").
- CP-B: approved by Egor Morozov (delegated policy, recommended option "Approve the oracle"); red-0-1 exit 0, 14 of 14
  planned tests class `assertion`, accepted; lock epoch 1 (182 files, 105 runner, 77 scan).
- Round 1 escalation `decision-needed` (f-894b09797380, f-acb392c9069d, f-2962a53c96cf): decided by Egor Morozov
  (delegated policy, recommended option): the criterion of f-e4234643ed2a requires skipIf/runIf coverage; the
  removal exemption applies only to names whose call (or enclosing suite) is conditionally skipped (`skipIf`/`runIf`),
  the static scan recognises these calls; any other runner-omitted name is a removal. `carried-f-e4234643ed2a#AC-1`
  refined, `#AC-3` added. The locked test `lock-carried.test.ts::... > a runner-omitted name still present in the scan
  is not removed` contradicts the refined criterion and is amended through a test-wrong conflict.
- Extra round 1 granted by Egor Morozov (delegated policy, prefer fixing over deferring) to fix the confirmed findings
  f-4be7d4ca751d, f-894b09797380, f-acb392c9069d (medium/low, skipIf/runIf), f-5b04e9cf04e8 (skipped vs absent),
  f-730feadafd4a and f-7f6001277672 (each-suite callback bound and name normalisation), f-1ff5c5ba34e6 and
  f-3f4f0914f0d2 (single-line, control-free messages).
