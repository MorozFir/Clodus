---
stage: report
bolt: bolt-execution-run-state-93c27685
created: 2026-11-03T05:00:00Z
---

# Verification Report - bolt-execution

Source: `aidlc-gate report --bolt bolt-execution-run-state-93c27685 --json`. The finding list is in `review-findings.md`.

## Summary

- **Bolt**: bolt-execution-run-state-93c27685
- **Base commit**: 4d86d6f78a45e89df29578233b26ece96830ec89
- **Reviewed tree**: bdf61926f46ad8b84487f35bc2d8da38a98fce55
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-11-03T00:23:14Z) and CP-B (2026-11-03T00:55:28Z), `approved_by: recommendation`, rule `single-review.recommendation`, reason `review after bolt end`; no gate resume, no conflict
- **Last decision**: done (single-round)
- **Findings**: 10 OPEN, 0 FIXED, 1 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 11 | 1 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; one test classed `timeout` (assertion text echoed "timed out") | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass; all planned tests class `assertion` | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |

- Changed-line coverage: 0.915
- Stability runs and mutation: as in `verification/gates/green-0-1.json`

## Findings by Status

### OPEN

- f-f0f7adb1f9c7 (low, `ac-not-met`, load-bearing): `git worktree list` failure on `start --resume` does not name the class `git failure` (`scheduler/ports.ts:104`; `run-named-causes#AC-1`).
- f-7f3f64fe1887 (medium): run record appended outside the finish lock dirties the topic worktree (`finish.ts:210`).
- f-e7d1a5dcaecc (medium): a retried finish reuses the first record even when the outcome changed (`finish.ts:210`).
- f-40e4e5b997e5 (low, needs decision): `finish` exits 0 in `pr` mode although nothing was merged (`integration.ts:636`).
- f-6ed28ae05bf9 (low): non-zero integrate after a committed merge is reported as nothing merged.
- f-30e9c3d79503 (low): retry of a finished run left by the earlier version appends a second record.
- f-eb506d2f9f62 (low): lock timeout of the finish lock is not tested.
- f-5869c566ed4f (low): settlement of f-912a58adb5b4 cites a test that never sees exit 0 without JSON.
- f-f95058a2686c (low): the literal start-retry scenario of AC-2 is tested but not listed in the traceability.
- f-3ee20d1ab55b (info): locked admission runs git subprocesses inside the run-state lock.

### FIXED

None.

### REFUTED

- f-bee4faf61de5: refuted by the independent lens (`already-handled`).

### ACCEPTED

None.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 626 files | CP-B (recommendation) |

## Residual Risks

- The open findings above; the load-bearing one (f-f0f7adb1f9c7) and the two medium finds concern error naming and retry/lock edges of `finish`, not the admission lock or the integration outcome.

## Manual Criteria

- `run-named-causes#AC-2`: the settlement table of the 21 listed findings is in `vc-03-implementation-notes.md`; the functional verifier cites one wrong test for f-912a58adb5b4 (f-5869c566ed4f); pending CP-C.

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt bolt-execution-run-state-93c27685 --name report --approved-by <human>`, then `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix pass**: for f-f0f7adb1f9c7 (load-bearing `ac-not-met`)
3 - **Accept**
4 - **Defer**
