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
- **Reviewed tree**: 857b6de0ac21f10ed26945e7791cca756ded8ec7
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (`checkpoint plan`, 2026-12-16T14:36:04Z) and CP-B (`checkpoint tests`,
  2026-12-16T14:43:16Z) recorded by the coordinator, rule `single-review.recommendation`, reason
  `review after bolt end`; `resume` after `green-attempts-exhausted` recorded by the coordinator, rule
  `autonomous.procedural`, 2026-12-16T16:09:43Z
- **Last decision**: done (`single-round`)
- **Findings**: 2 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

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

- Green attempts 1-4 were run by the coordinator. Attempt 4 used `TMPDIR` outside `/tmp`;
  `verification.timeouts.command_ms` of this bolt is 1800000.
- Changed-line coverage: 0.9839, 244 of 248 (threshold 0.2); changed-branch coverage: 0.9432, 83 of 88 (threshold 0.2)
- Flaky tests of the passing run: none
- Mutation: not run

## Findings by Status

### OPEN

- `f-4b5dec27323d`, medium (lowered from high by the refuter), load-bearing, confirmed: an invalid value in the
  personal `notify` block is reported against `memory-bank/autonomy.yaml` instead of
  `memory-bank/autonomy.local.yaml` (`local-overlay-loader#AC-3`). Exit code 5 is correct. The merged block is read by
  `src/run/questions/notify.ts`, which is outside the owned paths of this bolt.
- `f-a2c94de7a25d`, info, needs a decision: `notify.command` of an untracked `autonomy.local.yaml` selects the program
  run by `aidlc-run inbox`. The committed `autonomy.yaml` already allows the same.

### FIXED

None

### REFUTED

None

### ACCEPTED

None

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind    | Findings or conflict | Files     | Approved by                              |
|-------|---------|----------------------|-----------|------------------------------------------|
| 1     | initial | -                    | 722 files | CP-B recorded by recommendation          |

## Residual Risks

- `f-4b5dec27323d` and `f-a2c94de7a25d` as above, until CP-C.
- `.gitignore` lists no entry for `git.local.yaml`, `execution.local.yaml` or `autonomy.local.yaml`; the security
  review assigns the entry to unit `project-scope`, story `gitignore-block`.
- Not traced: `src/run/scheduler/limits.ts` labels a limit set by `execution.local.yaml` with the project file.
- `key-classification#AC-3`: the key list is rendered by `renderSettingsKeys()`; the documentation page belongs to
  unit `installer-docs`.
- The verification loop was initialised twice: `stub_files` was declared after the first `init`. The first state is in
  `verification.aborted-20261216T143600Z/`.

## Manual Criteria

None recorded by the gate. The functional review marks `key-classification#AC-3` as needing a human check.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt <id> --name report --approved-by <human>`, then run
    `aidlc-gate complete-check --bolt <id>` and `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt-id>`
2 - **Fix pass**: `aidlc-gate fix-pass --bolt <id> --finding f-4b5dec27323d --approved-by <human>`
3 - **Accept**: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`

Recommendation: option 2 for `f-4b5dec27323d`, with `integrations/specsmd/src/run/questions/notify.ts` added to the
owned paths; option 3 for `f-a2c94de7a25d`; then option 1.
