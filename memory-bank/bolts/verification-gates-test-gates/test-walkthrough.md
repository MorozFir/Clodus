---
stage: test
bolt: verification-gates-test-gates
created: 2026-10-05T21:57:00Z
---

## Test Report: verification-gates-test-gates

### Summary

- **Tests**: 542/542 passed in the workspace (31 files); 279 of them in `src/gate/tests` (18 files)
- **Coverage**: 95.62% statements, 89.33% branches (workspace; thresholds 80/75); `src/gate/tests` 95.47% statements, 89.3% branches, 100% functions (lowest modules: run-tests.ts 83.5%, traceability.ts 85.2%, run-step.ts 88.9% lines)
- **Checks**: `npm run check` at the repository root exit 0 (typecheck, eslint with zero warnings, prettier check, vitest with coverage); `npm run build -w integrations/specsmd` exit 0 and emits no `*.test.js`

### Test Files and Acceptance Criteria

| Story | Criterion | Evidence |
|-------|-----------|----------|
| verification-config-profiles | AC-1 example config validates, profile by `default_profile` or `detect` | `config.test.ts` "parseVerificationConfig (AC-1)", "profile resolution"; `schema.test.ts` "accepts the example config" |
| | AC-2 overrides merge, snapshot reproducible | `config.test.ts` "bolt overrides (AC-2)" (merge, shorthands, reproducible snapshot, round trip) |
| | AC-3 string command exits 5 | `config.test.ts` "commands are argument arrays (AC-3)" |
| | AC-4 known placeholders only | `config.test.ts` "placeholders (AC-4)" |
| | AC-5 missing tool exits 5 naming the command | `config.test.ts` "preflightTools (AC-5)"; `green.test.ts` "exits 5 before running anything" |
| | EC missing file, two profiles, threshold range | `config.test.ts` "loadVerificationConfig (EC-1)", "profile resolution (AC-1, EC-2)", "threshold validation (EC-3)" |
| red-gate-failure-classification | AC-1 Go classes | `classify.test.ts` "go test -json fixtures" (14 cases), `parse-go-test-json.test.ts` |
| | AC-2 vitest classes incl. suite errors | `classify.test.ts` "vitest fixtures" (9 cases), `parse-vitest-json.test.ts` |
| | AC-3 all failing for accepted reason exits 0 and writes `gates/red-<round>-<attempt>.json` | `red.test.ts` "exits 0 and writes gates/red-..." |
| | AC-4 passing test exits 3 listing it | `red.test.ts` "exits 3 listing a planned test that passes" |
| | AC-5 findings mode `not-reproduced` | `red.test.ts` "findings mode (AC-5)" |
| | EC absent id, sentinel in goroutine, command cannot start, duplicate names across packages | `red.test.ts` (class missing, exit 5), `classify.test.ts` (goroutine with and without sentinel, package-qualified ids) |
| test-lock-and-tamper-check | AC-1 epoch 1 records hashes, names, assertions, skips | `lock.test.ts` "epoch 1 lock (AC-1)", `test-scan.test.ts` |
| | AC-2 modified file reported, exit 4 | `lock.test.ts` "tamper check", `green.test.ts` "tamper (AC-6)" |
| | AC-3 non-additive extension refused unless amended | `lock.test.ts` "extension locks (AC-3, AC-4)" |
| | AC-4 additive extension increments epoch with findings | `lock.test.ts` "increments the epoch and records an extension" |
| | AC-5 special-casing signal | `lock.test.ts` "special-casing signal (AC-5)", `green.test.ts` "special-casing signal" |
| | EC new file after lock, fixture change, formatting-only | `lock.test.ts` "tamper check (AC-2, EC-1, EC-2, EC-3)" |
| green-gate-changed-line-coverage | AC-1 clean run, reviewed tree, exit 0 | `green.test.ts` "clean implementation (AC-1)" |
| | AC-2 failing test exits 3 | `green.test.ts` "failing steps (AC-2)" |
| | AC-3 flaky across `stability_runs` | `green.test.ts` "stability (AC-3, EC)" |
| | AC-4 lcov and coverprofile changed lines | `coverage.test.ts`, `parse-diff-lines.test.ts`, `green.test.ts` "changed-line coverage (AC-4, ...)" including Go profile |
| | AC-5 mutation advisory and gate | `green.test.ts` "mutation (AC-5)" |
| | AC-6 tamper exits 4 before tests | `green.test.ts` "exits 4 before running any command" |
| | EC no production lines, no branches, deleted file | `green.test.ts` and `coverage.test.ts` n/a, branch note, deleted file cases |

Schemas are exercised by `schema.test.ts` (published schemas against the example config and against the hand-written
validators, with mutation cases that both must reject).

### Notes

- Red observed before implementation: every module test failed with `not implemented` against stubs (config 48, parsers and
  classification 9 failing files, lock 29, schema/report 22, red 20, green 30, coverage group 18).
- `select.ts` was written together with its test; the test was re-run against a stub to confirm it fails for the right reason.
- No Go toolchain is installed on the workstation: Go fixtures follow the documented `test2json` and coverprofile formats.
