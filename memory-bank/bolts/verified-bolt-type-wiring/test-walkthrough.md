---
stage: test
bolt: verified-bolt-type-wiring
created: 2026-10-06T08:30:00Z
---

## Test Walkthrough: verified-bolt-type-wiring

### Summary

Tests were written before the code they exercise and watched fail for the intended reason: `git-worktree-tree.test.ts`
(`writeTreeOfWorkTree is not a function`), the two new `green.test.ts` cases (full-tree diff and `scope` missing),
`complete-check-tree.test.ts` (a change outside the globs after green was accepted), `test-scan.test.ts`
(`countCatchAllHandlers`/`maxTolerance` missing), `settings.test.ts` and `verification-config.test.ts` (files absent). The
end-to-end scenarios run against the finished gate and hook code and pass; the concurrency test was checked by mutation:
with the lock removed from `mutateState` it fails with a lost update (`hook_blocks: 0`), restored afterwards.

### Test Results

`npm run check` (typecheck, lint with zero warnings, format check, vitest with coverage thresholds, `aidlc-sync verify`)
passes: 89 test files, 1796 tests, repeated in three consecutive runs after the last code change. Test files of this bolt:

| File | Tests | Covers |
|------|-------|--------|
| `test/e2e/settings.test.ts` | 5 | hooks-settings-wiring AC-1..AC-4, EC `dist/` not built |
| `test/e2e/verification-config.test.ts` | 7 | project-verification-config AC-1, AC-3, AC-4, EC profiles |
| `test/e2e/clean-pass.test.ts` | 1 | loop-e2e-scenarios AC-1, project-verification-config AC-2 (real red/green on vitest) |
| `test/e2e/fix-converges.test.ts` | 1 | AC-2 |
| `test/e2e/no-progress.test.ts` | 1 | AC-3 |
| `test/e2e/oscillation.test.ts` | 1 | AC-4 |
| `test/e2e/tamper.test.ts` | 1 | AC-5 |
| `test/e2e/escalations.test.ts` | 2 | AC-6 (`conflict`, `verifier-failure`) |
| `test/e2e/premature-complete.test.ts` | 1 | AC-7 |
| `test/e2e/state-writers.test.ts` | 1 | coordinator item 4 |
| `src/shared/git-worktree-tree.test.ts` | 9 | `writeTreeOfWorkTree` |
| `src/gate/loop/complete-check-tree.test.ts` | 3 | reviewed tree in `complete-check` |
| `src/gate/tests/green.test.ts` (new cases) | 7 | full-tree diff, `scope`, test signals |
| `src/gate/tests/test-scan.test.ts` (new cases) | 10 | `countCatchAllHandlers`, `maxTolerance` |
| `src/gate/tests/gate-report.test.ts` (new case) | 1 | signal and scope validation |

### Acceptance Criteria Validation

- hooks-settings-wiring: AC-1 `settings file > matches design 6.1`; AC-2 `hook command lines > are inert without an active
  verified bolt`; AC-3 `... deny the edit of a locked test in phase implementing with the documented JSON`; AC-4 `settings
  file > has no keys besides hooks`; EC `... fail closed when dist/ is not built`.
- project-verification-config: AC-1 `passes aidlc-verification/v1 validation`; AC-2 `scenario clean-pass` (red gate
  classifies real vitest failures as `not-implemented`, green runs build, test, stability, coverage on real reports); AC-3
  `go profile follows the coding standards`; AC-4 `loop limits equal the design defaults, answers recorded in a comment`.
- loop-e2e-scenarios: `scenario clean-pass`, `fix-converges` (epoch 2, finding FIXED by the gate), `no-progress`
  (`no-progress`, exit 6), `oscillation` (ingest exit 6, `oscillation`), `tamper` (`sed -i` and `>>` denied by the hook,
  direct write caught by green with exit 4), `conflict`, `verifier-failure` (hook marks the role failed after two stops),
  `premature-complete` (hook denies `bolt-complete.cjs` with the failing conditions, also on a tree mismatch).

### Edge Cases and Time Budget

- Scenario time alone: 5-25 s; next to the whole suite on 14 cores: up to about 70 s. The first run with a 60 s limit timed
  out four times, so the limit is 120 s, overridable with `AIDLC_E2E_TIMEOUT_MS`.
- A rebuild of `dist/` by another test file during the copy of `dist/` caused one flaky failure; the copy is now accepted
  only when `dist/` is unchanged during it.

### Known Limits

- Calibration results are not on this branch, so they could not be used as extra evidence.
- Heuristic signals are reported, never enforced; Go variants are covered by unit tests, not by an E2E run (no Go module).
