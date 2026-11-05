---
stage: report
bolt: verification-gate-single-review-93c27685
created: 2026-11-02T01:30:00Z
---

# Verification Report - verification-gate

## Summary

- **Bolt**: verification-gate-single-review-93c27685
- **Base commit**: 2579bec5e537693958708917c384f7549287cc7f
- **Reviewed tree**: 76d898be7c9d5d5f5914fc242c90ccc840f35473 (green gate round 1, attempt 1)
- **Review round**: the bolt snapshot is a legacy snapshot (initialised before this change), so it ran under its own
  limits: round 1 plus one extra round restricted to the fix of f-a15a3b20bf81 (extra rounds used 1 of 1)
- **Recommendation records**: none; CP-A, CP-B, resumes and procedural conflicts were recorded by the coordinator
  (`autonomous.checkpoint`, `autonomous.procedural`, review after bolt end)
- **Last decision**: done (clean)
- **Findings**: 7 OPEN (advisory), 1 FIXED, 2 REFUTED, 11 ACCEPTED (as counted by the gate; the dispositions are
  listed below by kind)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 14 | 1 | escalate | decision-needed |
| 2 | ok | ok | ok | 7 | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass | `verification/gates/red-0-1.json` |
| green | 0 | 1..8 | 3 (1-3, 6-7), 0 (8) | attempts 1-3 and 6-7 failed (environment, three legacy e2e scenarios, coverage run flake, changed-line coverage); attempt 8 passed | `verification/gates/green-0-8.json` |
| red | 1 | 1 | 0 | pass (repro tests of f-a15a3b20bf81) | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.9605 (threshold 0.8); changed-branch coverage: 0.8884 (threshold 0.75)
- Stability: no flaky tests in the passing runs
- Mutation: advisory, not run

## Findings by Status

### OPEN

Advisory findings, none load-bearing: see `review-findings.md`.

### FIXED

- f-a15a3b20bf81 (high -> high, security): role runs could record recommendation records through the hook. Repro tests
  `src/gate/loop/single-review-role-run.test.ts` (3 tests), fixed in round 2 (`src/hook/bash-rules.ts`,
  `workerGateProblem` takes `roleRun`).

### REFUTED

- f-16a51672ec40: `resume --recommendation` and `checkpoints.implement: human` (not required by the spec).
- f-6f3bb85e1a9b: verifier failure deadlock in the single round (not required by the spec).

### ACCEPTED

- Accepted: f-7877117b8848 (worker profile still denies recommendation records), f-713dde5df55b, f-80f04556763f,
  f-b84064dda66a, f-39b6aa0ca278, f-5813a5ef7aaa, f-78113e72b0cc.
- Deferred: f-40853a28b15a, f-d531d55fa649, f-4132b6f98a94, f-d63029c3b76b, f-ff5773da0c73, f-d60e5ea7ff5b,
  f-6b0ee3060968 (round 1); f-41062c72ddf4, f-84f9ddf009ee, f-de4aa0fa5223, f-6a6fe0230510 (round 2).
- Approved by: coordinator (`autonomous.disposition`).

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | locked tests | CP-B (recommendation) |
| 2-17 | amendment | 16 test-wrong conflicts (stale tests of the old loop, removed round limits, legacy scenarios) | see `verification/conflicts.json` | coordinator (procedural) |
| 18 | amendment | legacy e2e scenarios | `test/e2e/{fix-converges,no-progress,oscillation}.test.ts` | coordinator (procedural) |
| 19 | extension | f-a15a3b20bf81 | `src/gate/loop/single-review-role-run.test.ts` | gate |

## Residual Risks

- The role-run ban on recommendation records exists in the Bash text guard only; the gate command accepts
  `--recommendation` from any worker-role caller (f-41062c72ddf4, f-84f9ddf009ee). Deferred.
- Under the subagent backend the bolt worker is itself an `agentId` caller, so the new ban also denies its
  recommendation records (f-6a6fe0230510, f-de4aa0fa5223); the coordinator records them, as for the accepted
  `profile.ts` gap. Deferred.
- A verifier failure in the single round has no re-run path; recorded as deferred in the implementation notes.
- The fix of f-a15a3b20bf81 was reviewed in the restricted extra round only.
- The bolt snapshot is legacy; production_globs of the snapshot were changed by the coordinator during the green gate
  (recorded as a defect).

## Manual Criteria

- None. The scope-change case of `checkpoint-recommendation-record#AC-3` is covered by the existing rule table.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt verification-gate-single-review-93c27685 --name report`, then run
    the bolt completion.
