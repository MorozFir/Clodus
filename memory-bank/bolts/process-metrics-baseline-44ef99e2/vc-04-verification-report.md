---
stage: report
bolt: process-metrics-baseline-44ef99e2
created: 2026-10-20T00:00:00Z
---

# Verification Report - process-metrics

Written from `aidlc-gate report --bolt process-metrics-baseline-44ef99e2 --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: process-metrics-baseline-44ef99e2
- **Base commit**: 45337f11eda9ad6883c08e1daa1cbf100577d792
- **Reviewed tree**: ae442661b9f3e8430c558d7492f3e399b83f1c30 (green-1-1)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 3 FIXED, 2 REFUTED, 26 ACCEPTED (CP-C: f-5bcad2160796 and f-c07ce01e3d2d accepted; f-6cf6274b9123, f-f69adb3519e6, f-6aa814cb55d1, f-e447a073cf45, f-d398ce67bae4 deferred with follow-up)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 25 | 0 | escalate | decision-needed |
| 2 | ok | ok | ok | 5 new | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass | `verification/gates/red-0-1.json` |
| green | 0 | 2 | 0 | pass | `verification/gates/green-0-2.json` |
| red | 1 | 1 | 0 | pass (repro tests) | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass, no failing or flaky tests, tamper check ok | `verification/gates/green-1-1.json` |

## Findings by Status

### OPEN (dispositioned at CP-C by Egor Morozov)

- `f-5bcad2160796` (medium): read-only property test. Marked `not-reproduced`; round 2 verifiers report `resolved` (property test in `metrics-cli.test.ts`, epoch 2). Proposed: accept.
- `f-c07ce01e3d2d` (medium): proposed-targets assertions. Marked `not-reproduced`; round 2 verifiers report `resolved` (`report.test.ts`, epoch 2). Proposed: accept.
- `f-6cf6274b9123` (medium, confirmed): the round 1 fix for the `integrate topic with` placeholder drops real branch names from `integrate <branch> with` subjects of legacy intents. The committed baseline is not affected. Duplicate: `f-f69adb3519e6` (low).
- `f-6aa814cb55d1` (low), `f-e447a073cf45` (info): a shallow clone is refused even when the range is complete.
- `f-d398ce67bae4` (low): run records and event logs are read through committed symlinks.

### FIXED

- `f-d62ad006e2f8` (medium): shallow history is refused (exit 3), round 1 fix.
- `f-db53ff16d4bf` (medium): placeholder `topic` is not counted as a branch, round 1 fix.
- `f-079deddeb0a5` (low): unsafe bolt id from frontmatter falls back to the directory name, round 1 fix.

### REFUTED

- `f-94f0b149735a`, `f-ad47115363e8`.

### ACCEPTED

- Accepted: `f-2c44ef84ee40`, `f-38e8914ee674`, `f-ad5cd2d4936d`.
- Deferred (non-blocking low/info, decision of 2026-10-19): the remaining ACCEPTED entries in `review-findings.md`.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | CP-B | Egor Morozov |
| 2 | extension | f-079deddeb0a5, f-5bcad2160796, f-c07ce01e3d2d, f-d62ad006e2f8, f-db53ff16d4bf | 4 test files | gate |

## Residual Risks

- Legacy intents whose topic branch is named only in `integrate <topic> with` subjects are under-counted in `git.branches` when the measured range has no PR or `Merge branch` subject (`f-6cf6274b9123`).
- Complete ranges in shallow clones are refused (conservative).

## Manual Criteria

- `baseline-report#AC-8`: targets.yaml written (memory-bank/intents/parallelisation-44ef99e2/metrics/targets.yaml); the requirements.md row is updated by the coordinator after integration (targets.yaml and requirements.md row; proposed targets are in `memory-bank/intents/parallelisation-44ef99e2/metrics/baseline.md`).
