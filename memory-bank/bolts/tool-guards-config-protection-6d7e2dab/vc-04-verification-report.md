---
stage: report
bolt: tool-guards-config-protection-6d7e2dab
created: 2026-12-11T12:55:00Z
---

# Verification Report - tool-guards

## Summary

- **Bolt**: tool-guards-config-protection-6d7e2dab
- **Base commit**: 3b09d45ec4597e6dac63fce5151128def2a6821c
- **Reviewed tree**: 11c7594214b9fddc7635e0c9e93b11be52e94f62
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A and CP-B, reason `review after bolt end`
- **Last decision**: done (single-round)
- **Findings**: 6 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok (worker's own scoped review, not independent) | 6 | 1 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; property test failed with a class that is not accepted | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |

- Changed-line coverage: 0.8796 (threshold 0.2); changed-branch coverage: 0.7624 (threshold 0.2)
- Stability runs: 3 configured; green gate passed
- Mutation (advisory): not run

## Findings by Status

### OPEN

- `f-b7b176bf63c4` high, security, load-bearing: session bolts return from `integrate` before the check configuration check.
- `f-2379aa648fab` medium, needs decision: Bash writes other than redirects and `tee` pass the hook.
- `f-c0e5bd2e91b9` medium, security: the hook misses writers that the test-lock guard detects.
- `f-78fce6f9e0e3` medium, security: the hook reads `owned_paths` from a `bolt.md` the role run can edit.
- `f-2f87ca19327f` low: the guard of a bound worker run is untested.
- `f-8fe411d2362b` low: Refusal in the --continue, pr and already-merged paths is untested.

### FIXED

None

### REFUTED

None

### ACCEPTED

None

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 692 files | CP-B recommendation |

## Residual Risks

- Until `f-b7b176bf63c4` is fixed, a session bolt can keep a configuration change made through Bash; only the MR/PR section lists it.

## Manual Criteria

None

## CP-C Options

Recommendation: fix pass for `f-b7b176bf63c4`; defer `f-2379aa648fab` and `f-c0e5bd2e91b9` (one follow-up: reuse the test-lock write detector in the guard), `f-78fce6f9e0e3` (read the record from the committed base), `f-2f87ca19327f` and `f-8fe411d2362b`.

1 - **Approve**
2 - **Fix pass**: `--finding f-b7b176bf63c4`
3 - **Accept**
4 - **Defer**
