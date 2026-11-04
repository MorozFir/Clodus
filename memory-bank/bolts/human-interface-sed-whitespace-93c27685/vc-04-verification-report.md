---
stage: report
bolt: human-interface-sed-whitespace-93c27685
created: 2026-11-05T08:00:00Z
---

# Verification Report - human-interface

## Summary

- **Bolt**: human-interface-sed-whitespace-93c27685
- **Base commit**: 35dcace88c454294e7e87686f0ba537dc5565625
- **Reviewed tree**: 62117dc9e8ef4a167523e5d19e2369eb0fec0489
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-11-04T20:00:27Z) and CP-B (2026-11-04T20:15:37Z), rule `single-review.recommendation`, reason `review after bolt end`, decided_by coordinator
- **Last decision**: done (single-round)
- **Findings**: 2 OPEN, 0 FIXED, 2 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 4 | 0 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; two property tests classed `panic` (fast-check throw) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass; all 7 tests `assertion` | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |

- Changed-line coverage: 1 (green gate report)
- Stability runs and mutation: as recorded in `green-0-1.json`

## Findings by Status

### OPEN

- f-413b69fdd1b9 (high, pre-existing, `worker-profile.ts:834`): ANSI-C quoted (`$'...'`) sed script passes the `sed -n` read check but runs `w`/`e`/`-i`. Origin predates this change; not load-bearing for this bolt.
- f-c2633694dd56 (low, confirmed): implementation notes claimed CR/VT/FF after a print command is an unknown command; the code skips it. Notes corrected after the round; the code behaviour is safe (GNU rejects the script).

### FIXED

None

### REFUTED

- f-79d859c843d9 (low): refuted, not required by spec.
- f-9751497c5860 (low): refuted, not required by spec.

### ACCEPTED

None

### Pre-existing

- f-413b69fdd1b9 (see OPEN).

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 641 files | CP-B recommendation |

## Residual Risks

- f-413b69fdd1b9: `$'...'` quoting bypass of the read guard, pre-existing; needs its own bolt (decode ANSI-C quoting in `parseCommandLine` or reject `$'`).
- Label end readings of sed implementations that end labels at only some of CR/VT/FF (BusyBox, unverified) are not covered; GNU sed is the target.

## Manual Criteria

none

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt human-interface-sed-whitespace-93c27685 --name report --approved-by <human>`, then `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix pass**: not applicable (no load-bearing finding of this bolt)
3 - **Accept**: f-c2633694dd56 (notes corrected)
4 - **Defer**: f-413b69fdd1b9 with follow-up bolt for ANSI-C quoting
