---
stage: plan
bolt: verification-gates-test-gates
created: 2026-10-05T16:55:00Z
---

## Implementation Plan: verification-gates-test-gates

### Objective

Library for the test gates of `aidlc-gate` (design 4.12-4.15): configuration loading and profiles, red gate with failure
classification, test lock with tamper detection, green gate with changed-line coverage. Library API only; the CLI
(`src/bin/aidlc-gate.ts`), loop state and the `verification/.lock` are owned by `verification-gates-loop-control`.

### Deliverables (owned paths only)

`integrations/specsmd/src/gate/tests/` (each module has a co-located `*.test.ts`):

| Module | Responsibility |
|--------|----------------|
| `types.ts` | shared types: profile, effective config, classification, lock, gate report |
| `config.ts` | load/validate `memory-bank/verification.yaml`, bolt override merge, profile resolution, command validation and placeholder expansion, tool preflight, reproducible snapshot |
| `canonical-json.ts` | key-sorted JSON serialization (deterministic gate outputs) |
| `traceability.ts` | extract and validate the `aidlc-traceability` block of `vc-02-test-plan.md` |
| `parse-go-test-json.ts`, `parse-vitest-json.ts` | machine test reports to a common result list |
| `classify.ts` | failure classes of design 4.12 per planned test |
| `parse-lcov.ts`, `parse-go-coverprofile.ts`, `parse-diff-lines.ts` | coverage and `git diff -U0` parsers |
| `coverage.ts` | changed-line / changed-branch coverage intersection |
| `parse-mutation.ts` | surviving mutants from a mutation report |
| `test-scan.ts` | test names, assertion counts and skip markers of a test file; string/number literals |
| `lock.ts` | lock snapshot, epoch creation (initial/extension/amendment), additive-only check, tamper check, special-casing signal |
| `gate-report.ts` | `aidlc-gate-report/v1` construction, validation, atomic writing |
| `red.ts`, `green.ts` | the two gates |

`integrations/specsmd/src/schema/{verification-config,test-lock,gate-report}.schema.json` - published JSON Schemas
(draft 2020-12). Validators are hand-written (no schema engine dependency, design 9.3) and checked against the schemas by
a test-only structural checker.

`integrations/specsmd/testdata/verification-gates-test-gates/**` - parser fixtures: `go test -json` (NDJSON), vitest JSON
(captured from the installed vitest), lcov (captured from vitest coverage), Go coverprofile, `git diff -U0`, configs.

### Decisions where the design leaves room

1. **Profile resolution order**: bolt override `profile` > the single profile whose `detect` files all exist >
   `default_profile` (also when several are detected) > exit 5. Matches "two profiles detected: `default_profile` wins;
   without it exit 5".
2. **Override shape** (`bolt.md` `verification:`): deep merge over top-level sections (`loop`, `thresholds`, `mutation`,
   `blocking`, `checkpoints`, `profiles`), plus flat shorthands named in design 4.4/4.10: `profile`, any `loop.*` key
   (`max_rounds`...), any `thresholds.*` key, `production_globs`, `test_globs`, `stub_files`. Unknown keys fail with exit 5.
3. **Placeholders**: `{out}`, `{dir}`, `{regex}` are substituted inside an argument; `{packages}` must be a whole
   argument and expands to several arguments. Any other `{name}` token fails validation.
4. **Test ids**: `<file>::<name>`; vitest name = ancestors + title joined with ` > `; Go name = `TestName/subtest`. The Go
   report is keyed by package import path, so a planned id is resolved to a package by matching the directory of the
   file against the import path suffix (this is the package qualification of the duplicate-name edge case).
5. **Report source**: a command containing `{out}` is read from that file (vitest); otherwise from stdout (Go NDJSON).
   Coverage: `{dir}/lcov.info` for lcov, `{out}` for Go coverprofile.
6. **Class mapping**: skipped planned tests count as `missing` (not executed). A failed Go test without panic or
   timeout is `assertion`. Sentinel text wins over other failure kinds. A package-level `[build failed]`/`[setup failed]`
   maps every planned test of that package to `build` (or `import` when the compiler output reports a missing package).
7. **Findings mode**: tests come from `extensions` of the traceability block (optionally filtered by `epoch`); a finding
   whose tests all pass is `not-reproduced` and does not fail the gate; other non-accepted classes still fail it.
8. **Assertion and skip patterns** are literal substrings from the profile (`assertion_patterns`, `skip_patterns`
   optional keys) with the defaults of design 4.13, so no pattern from a config file is compiled as a regular expression.
9. **Stability set** = locked test files that are new or differ from `base_commit` (blob id compare); their locked test
   names are rerun with `test_selected` (or `test` when absent) `thresholds.stability_runs` times.
10. **Changed lines** = `git diff -U0 base_commit` added lines of tracked files matching `production_globs` plus every
    line of untracked non-ignored production files (new files are not yet in git when the gate runs). Only
    instrumented lines (lcov `DA`, coverprofile blocks) are counted. A changed file with no record at all in the coverage
    report was never loaded by the tests: all its added lines count as uncovered and the file is listed under
    `uncovered_files` in the report. Deleted files are excluded.
11. **Mutation report** (design gives no format): `mutation-testing-report-schema` JSON (`files.<path>.mutants[]` with
    `status`, `mutatorName`, `location.start.line`) read from `{out}`; changed files are passed in the environment
    variable `AIDLC_CHANGED_FILES` (newline separated) because `{files}` is not an allowed placeholder. `mutation.mode: gate`
    without a mutation command is a configuration error (exit 5).
12. **Reviewed tree** = `writeTreeOfPaths` over the work tree files matching `production_globs` + `test_globs`; recorded
    only when the gate passes.
13. **Not implemented** (outside the story acceptance criteria, signals only): the "new catch-all handlers in tests" and
    "widened numeric tolerances" heuristics of design 4.13. The special-casing signal is implemented.

### Exit codes (design 7.3)

0 pass; 3 gate condition not met; 4 tamper (green and lock verification); 5 configuration (missing/invalid config,
unknown profile, string command, unknown placeholder, tool not installed, test command cannot start). Each gate returns
`{exitCode, report}`; configuration problems throw `ConfigError` (exit 5). The library never takes `verification/.lock`
and never changes loop state; `aidlc-gate` wraps calls.

### Test-first order

1. Stub modules with the final exported signatures throwing `Error("not implemented")`.
2. Tests per story from acceptance criteria and edge cases; run: every test must fail with `not implemented` (or on the
   missing fixture), not on a syntax or import error.
3. Implement module by module until green; run `npm run check -w integrations/specsmd`.

### Acceptance traceability

| Story | Acceptance criteria / edge cases | Test files |
|-------|----------------------------------|------------|
| verification-config-profiles | AC-1..5, EC-1..3 | `config.test.ts`, `schema.test.ts` |
| red-gate-failure-classification | AC-1..5, EC-1..4 | `classify.test.ts`, `parse-go-test-json.test.ts`, `parse-vitest-json.test.ts`, `traceability.test.ts`, `red.test.ts` |
| test-lock-and-tamper-check | AC-1..5, EC-1..3 | `test-scan.test.ts`, `lock.test.ts` |
| green-gate-changed-line-coverage | AC-1..6, EC-1..3 | `parse-lcov.test.ts`, `parse-go-coverprofile.test.ts`, `parse-diff-lines.test.ts`, `coverage.test.ts`, `parse-mutation.test.ts`, `green.test.ts` |

### Risks

- No Go toolchain on this workstation: Go fixtures are written by hand in the documented `go test -json` and
  coverprofile shapes. Mitigation: shapes follow the `test2json` event schema (`Action`, `Package`, `Test`, `Output`,
  `Elapsed`, `FailedBuild`).
- Vitest JSON shape depends on the vitest version: fixtures are captured from the installed one.
