---
stage: report
bolt: human-interface-stop-hook-coordinator-93c27685
created: 2026-11-05T13:10:00Z
---

# Verification Report - human-interface

## Summary

- **Bolt**: human-interface-stop-hook-coordinator-93c27685
- **Base commit**: 4a462514e3b15ff47ec31448b3264e9d31ac9c6f
- **Reviewed tree**: 5fa622158ff75a28610a48fbd94b0d933c194287
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-11-05T11:45:45Z) and CP-B (2026-11-05T12:07:07Z), reason `review after bolt end`; no gate resumes, no conflicts
- **Last decision**: done (single-round)
- **Findings**: 5 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 5 | 2 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; all planned tests failed with class assertion | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |

- Changed-line coverage: 0.92
- Prettier check by the coordinator: `session.ts`, `session.test.ts` clean; the locked `stop-hook-coordinator.test.ts` is not prettier-formatted

## Findings by Status

### OPEN

- f-00e50c4bdeaa (high, load-bearing, confirmed): isolation is compared with the root derived from the hook cwd. When the coordinator's hook cwd lies in the bolt worktree, the recorded worktree equals the root and the stop is still blocked. The fixture places the isolated bolt's state and git block in the coordinator root, a layout `aidlc-git bolt start --isolated` does not write.
- f-8d5551e77831 (high, load-bearing, needs decision, confirmed): same root cause as an ambiguity of AC-1: reading A (implemented and tested) versus reading B (the observed defect: coordinator session with cwd in the bolt worktree).
- f-3c1e3410e83b (low, confirmed): unreadable `bolt.md` is swallowed without a stderr diagnostic.
- f-940c15822eea (low, confirmed): helper `runsElsewhere` catches and discards read errors (standards, same location as f-3c1e3410e83b).
- f-98373506714c (low, confirmed): a session bolt whose recorded worktree is another existing checkout of the topic branch is skipped.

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
| 1 | initial | - | 644 files | CP-B recommendation (coordinator) |

## Residual Risks

- f-00e50c4bdeaa / f-8d5551e77831: the stop hook fix takes effect only in the layout where the coordinator root holds the active state of the isolated bolt together with a git block naming another worktree. A coordinator whose hook cwd is the bolt worktree is still blocked. Neither finding has category `ac-not-met` or is a security finding, so neither is selectable for the fix pass; a follow-up bolt is required.
- The three low findings concern diagnostics and a rare stale-record case; the fallback is fail-closed.

## Manual Criteria

none

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt <id> --name report --approved-by <human>`, then run
    `aidlc-gate complete-check --bolt <id>` and `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt-id>`
2 - **Fix pass**: not available for the open findings (no confirmed high/critical security finding and no load-bearing `ac-not-met` finding)
3 - **Accept**: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
