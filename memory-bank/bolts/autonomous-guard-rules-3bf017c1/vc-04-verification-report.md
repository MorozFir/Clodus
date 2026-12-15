---
stage: report
bolt: autonomous-guard-rules-3bf017c1
created: 2026-12-15T20:15:00Z
---

# Verification Report - autonomous-guard

## Summary

- **Bolt**: autonomous-guard-rules-3bf017c1
- **Base commit**: 821bc13906446fc454f090c90e0e96f2ec4cfc6f
- **Reviewed tree**: 3a8dc0b39888b036d981ad2d3becc8fd55a37e1f
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-12-15T17:12:15Z) and CP-B (2026-12-15T17:35:16Z), decided_by coordinator, level autonomous, rule `single-review.recommendation`, reason `review after bolt end`
- **Last decision**: done (single-round)
- **Findings**: 11 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 11 | 1 (f-d0ebadf3e9c5) | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; one property test not classified (fast-check wrapped the stub error) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 3 | fail; test command timed out (worker environment) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 0 | pass (run by the coordinator, AIDLC_GATE_COMMAND_TIMEOUT_MS=2700000, AIDLC_ROLE unset) | `verification/gates/green-0-3.json` |

- Changed-line coverage: 0.8741
- Stability runs and mutation: as recorded in `green-0-3.json`; no flaky tests reported

## Findings by Status

### OPEN

Tally: confirmed except f-6f879847bc40 (unverified). Full list in `review-findings.md`.

- f-d0ebadf3e9c5 (medium, ac-not-met, load-bearing): decide-allowed delegates cd- or assignment-prefixed publish lines that the hook denies; push-mr-decision-parity#AC-3. Hook is the stricter side, no unsafe allow.
- f-ad519d9366ec (low): same root cause as f-d0ebadf3e9c5, reported by edge-case.
- f-62ce3e8349a1 (medium): hook checks the requirements.md target, publish opens the MR to the `target` of merge-request.md.
- f-9eea812d9dc2 (medium): expanded action or `--confirm` words are classified as no push-mr command.
- f-6f879847bc40 (medium, unverified) and f-053d06b1f266 (medium, pre-existing): `glab mr accept` is not classified as push-mr.
- f-b07504046c69 (medium, needs decision): the autonomy level is read from files the session can edit; the unit brief documents this as the hook-only limit of the main session.
- f-8f6d8b223905 (low, needs decision): must the denial name the target below level autonomous.
- f-a16878360b30 (low): the target-name assertion matches "main session".
- f-b61ed1dea89b (low): `--intent --confirm` is reported as `--confirm` given more than once.
- f-86316d981bb1 (info): worker AIDLC_ROLE gets the role-run text for every push-mr command.

### FIXED

None

### REFUTED

None

### ACCEPTED

None

### Pre-existing

- f-053d06b1f266 (medium): `glab mr accept`; glab was not guarded before the bolt.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 710 files | CP-B recommendation (coordinator) |

## Residual Risks

- Main session and developer share one process identity; the level check for the main session is enforced by the hook only (documented limit); the tool-level point is the worker-role refusal of `aidlc-git` (bolt `publish-merge-command-3bf017c1`).
- Findings f-62ce3e8349a1, f-9eea812d9dc2, f-6f879847bc40 and f-053d06b1f266 are guard bypasses with deliberate construction; none can be exploited without the main session itself.

## Manual Criteria

- `push-mr-decision-parity#AC-4`: held by existing unchanged tests; pending confirmation at CP-C that the bolt diff leaves them unchanged.

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt autonomous-guard-rules-3bf017c1 --name report --approved-by <human>`, then `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix pass**: for the load-bearing f-d0ebadf3e9c5 (and f-ad519d9366ec, same cause)
3 - **Accept** / 4 - **Defer** the remaining findings with a rationale or follow-up
