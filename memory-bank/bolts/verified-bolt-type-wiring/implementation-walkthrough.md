---
stage: implement
bolt: verified-bolt-type-wiring
created: 2026-10-06T08:12:00Z
---

## Implementation Walkthrough: verified-bolt-type-wiring

### Summary

The bolt wires the verification loop into the repository and proves it end to end. Hooks are registered in
`.claude/settings.json`, the project configuration lives in `memory-bank/verification.yaml`, and
`integrations/specsmd/test/e2e/**` runs the whole loop through the built launchers with real `vitest` runs in a temporary
git repository. Four integration defects found by calibration were fixed test-first in paths owned by the gate bolts, as
agreed with the coordinator.

### Structure Overview

- Hook wiring and project config are data files read by the host and by `aidlc-gate`.
- The end-to-end layer is a fixture builder (`harness.ts`) plus one test file per scenario group. It never imports the
  gate or the hook as a library: it starts `bin/aidlc-gate` and the registered hook command lines as processes.

### Completed Work

- `.claude/settings.json`: `PreToolUse` (matcher `Edit|Write|MultiEdit|NotebookEdit|Bash`, 15 s), `SubagentStop` (30 s),
  `Stop` (15 s), `SessionStart` (matcher `resume|compact|clear`, 15 s); every command is
  `"$CLAUDE_PROJECT_DIR"/integrations/specsmd/bin/aidlc-hook <entry>` (design 6.1). The file had no earlier keys.
- `memory-bank/verification.yaml`: design 4.15 verbatim in values; `go` profile with `go test -json -race` and
  `golangci-lint run`, `ts` profile on the workspace toolchain, `default_profile: ts`, `mutation.mode: advisory`, comments
  (EN/RU) recording the answers Q1-Q5 of the human review.
- `integrations/specsmd/test/e2e/`:
  - `harness.ts`: fixture repository (stub module, project config copied verbatim, bolt, launchers, `dist/` snapshot,
    workspace `node_modules` symlink), `gate()`/`hook()` process runners (hook through the command of `settings.json`),
    step helpers (`toLocked`, `toImplementing`, `toVerifying`, `fixCycle`, `triage`), scripted role outputs with
    locations computed from the fixture file. Scenario timeout 120 s (`AIDLC_E2E_TIMEOUT_MS`).
  - `settings.test.ts`, `verification-config.test.ts`, `clean-pass.test.ts`, `fix-converges.test.ts`,
    `no-progress.test.ts`, `oscillation.test.ts`, `tamper.test.ts`, `premature-complete.test.ts`, `escalations.test.ts`
    (conflict, verifier-failure), `state-writers.test.ts`.
- Coordinator item 1 (reviewed tree): `shared/git.ts` `writeTreeOfWorkTree`; `gate/tests/worktree.ts` `reviewedTreeOf`
  (excludes `memory-bank/`); `gate/tests/green.ts` and `gate/loop/complete-check.ts` use it; the green report gets
  `scope`; `types.ts`, `gate-report.ts`, `gate-report.schema.json` updated.
- Coordinator item 2 (tamper signals): `gate/tests/test-scan.ts` `countCatchAllHandlers`, `maxTolerance`;
  `gate/tests/lock.ts` `findTestFileSignals`; `green.ts` records `catch-all-handler` and `widened-tolerance` signals
  against the base commit; `GateSignal` union in `types.ts`, `gate-report.ts`, schema; `shared/git.ts` `showFileAt`.
- Coordinator item 4 (state writers): verified that `aidlc-hook` writes `state.json` only through `mutateState`
  (`verification/.lock` + `writeAtomic`, the primitives of `aidlc-gate`); recorded as an accepted deviation in design 4.3;
  `state-writers.test.ts` covers it.
- `design.md`: 4.3 deviation, 4.13 signal kinds, 4.14 step 7.

### Key Decisions

- The fixture uses the project `verification.yaml` unchanged; scenarios other than `clean-pass` apply a bolt override
  (`verification:` in `bolt.md`) that keeps one stability re-run and drops build, typecheck, lint and coverage, because those
  steps are exercised by `clean-pass` and by the unit tests and they dominate the run time.
- `reviewed_tree` is seeded from `base_commit` and `memory-bank/` keeps base content: this keeps `git diff <base_commit>
  <reviewed_tree>` free of phantom deletions and makes `complete-check` immune to documents written after green.
- The hook stays a second writer of `state.json` (documented) instead of delegating to `aidlc-gate`, which would start a
  second process inside the hook timeout.
- The scenario timeout is 120 s instead of the 60 s of the story: measured wall time next to the whole suite reached 60 s
  (see the test walkthrough).

### Deviations from Plan

- Test files are split per scenario group instead of one `scenarios.test.ts` (parallel workers, lower wall time).
- Scenario timeout 120 s (story: 60 s). Reported to the coordinator.
- Calibration results (coordinator item 3) are not merged on this branch: no E2E evidence derived from them.

### Dependencies and Notes

- Requires built `dist/` (`npm ci` runs `prepare`); the harness rebuilds when a source file is newer than the build and
  copies `dist/` per worker process.
- Follow-up candidates: a real `bolt-complete.cjs` run in the fixture (the hook decision is covered, the script itself is
  upstream and unchanged); tolerance signal for Go `InDelta` is covered by unit tests only.
