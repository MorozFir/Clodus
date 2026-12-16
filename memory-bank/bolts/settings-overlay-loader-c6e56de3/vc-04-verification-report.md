---
stage: report
bolt: settings-overlay-loader-c6e56de3
created: 2026-12-16T17:05:00Z
---

# Verification Report - settings-overlay

Gate values are quoted from `aidlc-gate report --json`; the finding list is in `review-findings.md`.

## Summary

- **Bolt**: settings-overlay-loader-c6e56de3
- **Base commit**: a0b474ffd3f52bff4f88f3a4007420596cbec420
- **Reviewed tree**: 0118598b6d3ff518953e9ba7229897afa85bf11f
- **Review round**: 1 (fix passes used: 1 of 1)
- **Recommendation records**: CP-A (`checkpoint plan`, 2026-12-16T14:36:04Z) and CP-B (`checkpoint tests`,
  2026-12-16T14:43:16Z) recorded by the coordinator, rule `single-review.recommendation`, reason
  `review after bolt end`; `resume` after `green-attempts-exhausted` recorded by the coordinator, rule
  `autonomous.procedural`, 2026-12-16T16:09:43Z
- **Coordinator dispositions**: `fix-pass` and `finding accept`, rule `autonomous.disposition`, 2026-12-16T16:55:57Z
- **CP-C**: approved by the coordinator, rule `autonomous.checkpoint`, 2026-12-16T18:09:18Z
- **Last decision**: done (`single-round`)
- **Findings**: 0 OPEN, 1 FIXED, 0 REFUTED, 1 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case    | Findings ingested | Load-bearing open | Decision | Reasons      |
|-------|----------|------------|--------------|-------------------|-------------------|----------|--------------|
| 1     | ok       | ok         | not selected | 2                 | 1                 | done     | single-round |

## Gate Results

| Gate  | Round | Attempt | Exit code | Result                                      | Report                              |
|-------|-------|---------|-----------|---------------------------------------------|-------------------------------------|
| red   | 0     | 1       | 0         | pass                                        | `verification/gates/red-0-1.json`   |
| green | 0     | 1       | 3         | fail; command timeout                       | `verification/gates/green-0-1.json` |
| green | 0     | 2       | 3         | fail; command timeout                       | `verification/gates/green-0-2.json` |
| green | 0     | 3       | 3         | fail; `/tmp` out of space, 11 tests failing | `verification/gates/green-0-3.json` |
| green | 0     | 4       | 0         | pass                                        | `verification/gates/green-0-4.json` |
| red   | 1     | 1       | 0         | pass; findings mode                         | `verification/gates/red-1-1.json`   |
| green | 1     | 1       | 0         | pass                                        | `verification/gates/green-1-1.json` |

- The green attempts and the fix-pass gates were run by the coordinator with `TMPDIR` outside `/tmp` from round 0
  attempt 4 on; `verification.timeouts.command_ms` of this bolt is 1800000.
- Changed-line coverage: 0.9823, 278 of 283 (threshold 0.2); changed-branch coverage: 0.9412, 96 of 102 (threshold 0.2)
- Flaky tests of the passing run: none
- Mutation: not run

## Findings by Status

### OPEN

None

### FIXED

- `f-4b5dec27323d`, medium (lowered from high by the refuter): an invalid value in the personal `notify` block was
  reported against `memory-bank/autonomy.yaml` (`local-overlay-loader#AC-3`). Repro tests in
  `src/shared/settings-overlay-notify.test.ts`; fixed in the fix pass of round 1.

### REFUTED

None

### ACCEPTED

- `f-a2c94de7a25d`, info, accepted by the coordinator: `notify.command` of an untracked `autonomy.local.yaml` selects
  the program run by `aidlc-run inbox`. The committed `autonomy.yaml` already allows the same.

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind      | Findings or conflict | Files                                              | Approved by                     |
|-------|-----------|----------------------|----------------------------------------------------|---------------------------------|
| 1     | initial   | -                    | 722 files                                          | CP-B recorded by recommendation |
| 2     | extension | `f-4b5dec27323d`     | `src/shared/settings-overlay-notify.test.ts` added | gate                            |

## Residual Risks

- `f-a2c94de7a25d` as above.
- `.gitignore` lists no entry for `git.local.yaml`, `execution.local.yaml` or `autonomy.local.yaml`; the security
  review assigns the entry to unit `project-scope`, story `gitignore-block`.
- Not traced: `src/run/scheduler/limits.ts` labels a limit set by `execution.local.yaml` with the project file.
- The verification loop was initialised twice: `stub_files` was declared after the first `init`. The first state is in
  `verification.aborted-20261216T143600Z/`.

## Deferred Follow-ups

- `key-classification#AC-3`: the documentation page of the key list, rendered by `renderSettingsKeys()`, belongs to
  unit `installer-docs`.

## Manual Criteria

None recorded by the gate. The functional review marks `key-classification#AC-3` as needing a human check; see
Deferred Follow-ups.
