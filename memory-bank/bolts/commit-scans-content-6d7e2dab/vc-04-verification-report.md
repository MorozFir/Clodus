---
stage: report
bolt: commit-scans-content-6d7e2dab
created: 2026-12-10T21:31:06Z
---

# Verification Report - commit scans (content)

## Summary

- **Bolt**: commit-scans-content-6d7e2dab
- **Base commit**: ef2a406dc9db7fa3aa80a094034cf9c381be1eed
- **Reviewed tree**: af0ef1bd061dc1248fe1426728db31cf88b677ea
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A, CP-B (`review after bolt end`)
- **Last decision**: done (single-round)
- **Findings**: 7 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok (by the bolt worker, not independent) | 7 | 0 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |

- Changed-line coverage: 124/124 (threshold 0.2); changed-branch coverage: 42/43 (threshold 0.2)
- Stability runs: 3, flaky tests: none
- Mutation: not configured

## Findings by Status

### OPEN

All confirmed by one independent verdict each; none is load-bearing or eligible for the fix pass. Proposed settlement at CP-C:

- f-0c06362b3e4c (medium): Unicode tag characters and other default-ignorable code points pass. Defer: extend the character set beyond FR-11 wording.
- f-5ea2ee42e772 (medium): a rename or move into a scoped path brings unchanged lines unscanned. Defer: scan moved content when the source path is outside the rule scope.
- f-51656bd6ef31 (low, needs decision): home paths glued to a preceding letter or flag pass. Defer; the reading was fixed in vc-01-plan.md so that URL paths pass.
- f-5f7046c21fb5 (low): further Windows and WSL path forms pass. Defer.
- f-599f40909e68 (low): user names starting with `_` pass. Accept: rare.
- f-f9ddd7c126a7 (low): no test that the secret allow-list leaves the new rules active. Defer: add the test.
- f-185c8bbbfdc8 (info): emoji joiner sequences and a leading BOM are refused. Accept: follows the story.

### FIXED

None.

### REFUTED

None.

### ACCEPTED

None before CP-C.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 689 files | recommendation (CP-B) |

## Residual Risks

- The seven open findings above; the two medium ones are bypasses of the new rules.

## Manual Criteria

- None.

## CP-C Options

1 - **Approve** with the settlement above.
2 - **Fix pass**: no finding is eligible.
3 - **Accept** / 4 - **Defer**: per finding.
