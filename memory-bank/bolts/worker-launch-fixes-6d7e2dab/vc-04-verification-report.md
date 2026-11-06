---
stage: report
bolt: worker-launch-fixes-6d7e2dab
created: 2026-11-06T19:10:00Z
---

# Verification Report - worker-launch

Source: `aidlc-gate report --bolt worker-launch-fixes-6d7e2dab --json`. Finding details: `review-findings.md`.

## Summary

- **Bolt**: worker-launch-fixes-6d7e2dab
- **Base commit**: b47fa22679ebd13a21dcce408e7b261977ab5485
- **Reviewed tree**: 31ee46b46788bc09862fa71a5225861acc3a606c (green-0-2)
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-11-06T17:09:11Z) and CP-B (2026-11-06T17:27:30Z), `approved_by: recommendation`, decided_by coordinator, reason `review after bolt end`
- **Last decision**: done (single-round)
- **Findings**: 11 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 11 | 0 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass (planned; 17 assertion, 2 not-implemented) | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail: `hook-spawn.test.ts::built hook through the launcher > blocks a stop mid-loop and then allows it` (launcher mode 755, fixed by the coordinator; no git change) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass | `verification/gates/green-0-2.json` |

- Changed-line coverage: 0.9882 (threshold 0.8); changed-branch coverage: see `green-0-2.json`
- Green gates ran from the coordinator environment: 29 hook tests fail only inside a worker terminal because the hook reads the worker settings.
- Mutation: advisory, see `green-0-2.json`

## Findings by Status

### OPEN

Medium (need disposition):
- f-716c2df254ad: Resume treats any node_modules directory as a completed install (`start-install.ts:26`), confirmed.
- f-81713ada19c7: Completion-script allow rule uses a cwd-relative path a worker can plant (`profile.ts:272`), confirmed.
- f-dba1dd449184: AC-2 test checks a timeout message that no production path emits (`launch.test.ts:288`), confirmed.
- f-fd42c4e2ecd4: Wait timeout of 300 s exceeds the coordinator's default command timeout (`bolt-start.md:214`), confirmed.

Low: f-0b1b340e98f5 (install refusal quotes first stderr line, confirmed), f-2db3fe33555a (failed wait leaves a starting run and a live terminal), f-6e99449f5c56 (skill order check first/last, confirmed), f-dcc2ff88725c (npm ci timeout 900 s vs coordinator command timeout).

Info (need decision): f-1bc525510d93 (`npm ci` lifecycle scripts outside any profile), f-79adf17d15a8 (reading of "a generated profile": orchestration rule only for Orca launches). Info: f-dd3c2b931706 (npm ci ignores the runner environment snapshot).

No finding is load-bearing, so none is selectable for the fix pass.

### FIXED

None

### REFUTED

None

### ACCEPTED

None

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 648 files | CP-B recommendation (coordinator) |

## Residual Risks

- Resume with a partial `node_modules` skips the install (f-716c2df254ad).
- A worker can run its own script under the completion-script allow rule in projects without verification commands (f-81713ada19c7); verification commands already give this capability when configured.
- Skill-level timeout handling of the readiness wait is documented but not enforced by code or a precise test (f-fd42c4e2ecd4, f-dba1dd449184, f-2db3fe33555a).

## Manual Criteria

None

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt worker-launch-fixes-6d7e2dab --name report --approved-by <human>`, then `aidlc-gate complete-check` and `node .specsmd/aidlc/scripts/bolt-complete.cjs worker-launch-fixes-6d7e2dab`
2 - **Fix pass**: only for load-bearing findings; none qualifies
3 - **Accept**: `aidlc-gate finding accept --bolt worker-launch-fixes-6d7e2dab --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: same with `--kind deferred --follow-up <text>`
