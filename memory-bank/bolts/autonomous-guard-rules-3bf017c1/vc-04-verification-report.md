---
stage: report
bolt: autonomous-guard-rules-3bf017c1
created: 2026-12-15T20:15:00Z
updated: 2026-12-16T05:00:00Z
---

# Verification Report - autonomous-guard

## Summary

- **Bolt**: autonomous-guard-rules-3bf017c1
- **Base commit**: 821bc13906446fc454f090c90e0e96f2ec4cfc6f
- **Reviewed tree**: c8cfa95f2e1807eb6e50f1c9246ee40eeed89142 (green of the fix pass); first green 3a8dc0b39888b036d981ad2d3becc8fd55a37e1f
- **Review round**: 1 (fix passes used: 1 of 1)
- **Recommendation records**: CP-A (2026-12-15T17:12:15Z) and CP-B (2026-12-15T17:35:16Z), decided_by coordinator, level autonomous, rule `single-review.recommendation`, reason `review after bolt end`
- **CP-C**: checkpoint report approved by Egor Morozov at 2026-12-15T21:18:49Z
- **Last decision**: done (single-round)
- **Findings**: 0 OPEN, 1 FIXED, 0 REFUTED, 10 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 11 | 1 (f-d0ebadf3e9c5, fixed in the fix pass) | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; one property test not classified | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 3 | fail; test command timed out (worker environment) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 0 | pass (coordinator, AIDLC_GATE_COMMAND_TIMEOUT_MS=2700000) | `verification/gates/green-0-3.json` |
| red (findings) | 1 | 1 | 0 | pass | `verification/gates/red-1-1.json` |
| green (fix pass) | 1 | 1 | 0 | pass (coordinator) | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.8741 (first green), 0.9026 (fix-pass green)

## Findings by Status

### OPEN

None

### FIXED

- f-d0ebadf3e9c5 (medium, ac-not-met): decide-allowed delegated cd- or assignment-prefixed publish lines that the hook denies; repro tests `push-mr-parity-lines.test.ts` (4 tests), fixed in round 1 by a shared line check `publishLineProblem` in `autonomy/publish-policy.ts`.

### REFUTED

None

### ACCEPTED

Accepted by Egor Morozov at CP-C:

- f-ad519d9366ec (low, accepted): same cause as f-d0ebadf3e9c5, resolved by its fix.
- f-8f6d8b223905 (low, accepted), f-a16878360b30 (low, accepted), f-b61ed1dea89b (low, accepted), f-86316d981bb1 (info, accepted).
- Deferred: f-9eea812d9dc2 (medium, expanded action or `--confirm` words) and f-b07504046c69 (medium, level read from editable files) to bolt autonomous-guard-hardening-3bf017c1; f-62ce3e8349a1 (medium, target from merge-request.md), f-6f879847bc40 and f-053d06b1f266 (medium, `glab mr accept` alias).

### Pre-existing

- f-053d06b1f266 (medium, deferred): `glab mr accept`; glab was not guarded before the bolt.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 710 files | CP-B recommendation (coordinator) |
| 2 | extension | f-d0ebadf3e9c5 | push-mr-parity-lines.test.ts (711 files total) | fix-pass, Egor Morozov |

## Residual Risks

- Main session and developer share one process identity; the level check for the main session is enforced by the hook only (documented limit); the tool-level point is the worker-role refusal of `aidlc-git` (bolt `publish-merge-command-3bf017c1`).
- Deferred guard bypasses (f-9eea812d9dc2, f-b07504046c69, f-62ce3e8349a1, f-6f879847bc40, f-053d06b1f266) are tracked for the hardening bolt autonomous-guard-hardening-3bf017c1.
- The hook judges the working directory against its call directory, decide-allowed against the repository root; identical on the test fixtures.

## Manual Criteria

- `push-mr-decision-parity#AC-4`: held by existing unchanged tests; the bolt diff leaves those test files unchanged and the green gates passed.
