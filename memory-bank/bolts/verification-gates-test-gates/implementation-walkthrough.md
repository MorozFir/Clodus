---
stage: implement
bolt: verification-gates-test-gates
created: 2026-10-05T21:54:00Z
---

## Implementation Walkthrough: verification-gates-test-gates

### Summary

Library for the test gates of `aidlc-gate` in `integrations/specsmd/src/gate/tests/`: configuration loading with bolt
overrides, red gate with failure classification, test lock with tamper detection, green gate with changed-line coverage.
Tests were written first from the acceptance criteria and edge cases against stub modules (every test failed with
`not implemented`), then the modules were implemented until green. The CLI, loop state and `verification/.lock` belong
to `verification-gates-loop-control`; the library takes explicit `round`, `attempt` and `gatesDir`.

### Structure Overview

| Module | Role |
|--------|------|
| `types.ts` | config, lock, report and classification types |
| `config.ts` | `parseVerificationConfig`, `loadVerificationConfig`, `resolveEffectiveConfig`, `loadEffectiveConfig`, `snapshotConfig`, `parseSnapshot`, `expandCommand`, `preflightTools`, `ConfigError` (exit 5) |
| `traceability.ts`, `select.ts` | `aidlc-traceability` block reader; selection regex and packages for `test_selected` |
| `parse-go-test-json.ts`, `parse-vitest-json.ts`, `test-report.ts` | machine report parsers and the common report shape |
| `classify.ts` | classes `assertion`, `not-implemented`, `passed`, `build`, `import`, `panic`, `timeout`, `missing` |
| `run-tests.ts`, `run-step.ts` | command runners (no shell, process group kill on timeout) |
| `red.ts` | `runRedGate` (planned and `findings` mode) |
| `test-scan.ts`, `worktree.ts`, `lock.ts` | static test scan, work tree listing, `createLock`, `checkTamper`, `findSpecialCasing`, `readLock`, `writeLock`, `LockRefusedError` (exit 3), `LockInvalidError` (exit 4) |
| `gate-report.ts`, `shape.ts` | `aidlc-gate-report/v1` validation and atomic writing |
| `parse-lcov.ts`, `parse-go-coverprofile.ts`, `parse-diff-lines.ts`, `changed-lines.ts`, `coverage.ts` | changed-line and changed-branch coverage |
| `parse-mutation.ts` | surviving mutants |
| `green.ts` | `runGreenGate` |

Schemas: `src/schema/{verification-config,test-lock,gate-report}.schema.json`. Fixtures:
`testdata/verification-gates-test-gates/`.

### Completed Work

- [x] story verification-config-profiles - validation, defaults, overrides, profile resolution, commands as argument arrays, placeholders, preflight, snapshot
- [x] story red-gate-failure-classification - classes of design 4.12 for Go and vitest reports, red gate report and exit codes, findings mode
- [x] story test-lock-and-tamper-check - epoch 1 lock, additive-only extension epochs, amendments, tamper check, special-casing signal
- [x] story green-gate-changed-line-coverage - tamper first, build, typecheck, lint, tests, stability, changed-line coverage, mutation, reviewed tree

### Key Decisions

See `implementation-plan.md` (decisions 1-13). Additional points settled during implementation:

- Production code for coverage is a file that matches `production_globs` and does not match `test_globs`; co-located test files are not production.
- A changed file absent from the coverage report counts all its added lines as uncovered and is listed in `coverage.uncovered_files`.
- A relative coverage path that fits several changed files is not guessed; the files are treated as uncovered and a note is recorded.
- Reports contain the unexpanded command templates and no durations, so identical inputs give byte-identical reports (the clock is injectable).
- Test-time scaffolding: hermetic fake test tools written as `node` scripts; real vitest output and lcov were captured from the installed vitest, Go fixtures were written by hand because no Go toolchain is installed.

### Deviations from the design

- Mutation report format and the `AIDLC_CHANGED_FILES` environment variable are not specified in design 4.14; they are defined here (mutation-testing-report-schema JSON).
- The heuristics "new catch-all handlers in tests" and "widened numeric tolerances" of design 4.13 are not implemented (outside the story acceptance criteria); the special-casing signal is.
- Optional profile keys `assertion_patterns`, `skip_patterns`, `mutation_format` were added to the config schema; bolt overrides accept flat shorthands (`max_rounds`, `stability_runs`, `production_globs`, `test_globs`, `stub_files`).
