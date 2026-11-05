---
stage: report
bolt: human-interface-stop-hook-worker-text-93c27685
created: 2026-11-05T16:30:00Z
---

# Verification Report - human-interface

## Summary

- **Bolt**: human-interface-stop-hook-worker-text-93c27685
- **Base commit**: b534bc9d4523fd5ef2d2a0edd170a64e0dcbb41c
- **Reviewed tree**: e4fb1f8a051a9a0b345551dc7960582dd4faa067
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-11-05T15:38:21Z), CP-B (2026-11-05T15:46:56Z), reason `review after bolt end`
- **Last decision**: done (single-round)
- **Findings**: 3 OPEN, 0 FIXED, 1 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 4 | 0 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail (changed-branch coverage) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail (changed-branch coverage) | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 0 | pass | `verification/gates/green-0-3.json` |

- Changed-line coverage: 1 on attempt 3 (0.8125 on attempts 1 and 2). Attempts 1 and 2 failed changed-branch coverage
  (8/11 = 0.727 against 0.75) because of the unreachable `checkpoint` mapping, removed before attempt 3.

## Findings by Status

### OPEN

- `f-92cad4b984b1` low: boolean `worker` lacks the is/has/can prefix (`session.ts:107`).
- `f-cb6eb5dc111e` info: the `checkpoint` mapping of the plan interpretation is not implemented (`session.ts:41`);
  deliberate, see `vc-03-implementation-notes.md`.
- `f-fdfb51a7e7c3` low (confirmed): worker text unchanged for `aidlc-gate lock` in extending-tests is untested.

### REFUTED

- `f-f8efd83aa094`: refuted (unreachable).

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 647 files | CP-B recommendation |

## Residual Risks

- The `checkpoint` to `CP-A/B/C ready` mapping is absent; it is needed only if a checkpoint phase becomes automatic.
- The exact coordinator message `run green` is taken from the run instructions of the worker, not from a file in the
  repository.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**, 2 - **Fix pass** (no eligible finding), 3 - **Accept**, 4 - **Defer** as in the template.
