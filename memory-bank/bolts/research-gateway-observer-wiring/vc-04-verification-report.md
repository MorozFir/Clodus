---
stage: report
bolt: research-gateway-observer-wiring
created: 2026-10-16T12:50:00Z
---

# Verification Report - research-gateway

## Summary

- **Bolt**: research-gateway-observer-wiring
- **Base commit**: 47aa74ce6dac50a8b0883a0a1ee5c058e3018820
- **Reviewed tree**: 189dce7d7ce8fb4b2bad68cd10c5bdcb9d0e07a7
- **Rounds**: 1 (extra rounds granted: 0)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 0 FIXED, 1 REFUTED, 2 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 3 | 0 | done | clean (after `decision-needed` escalation resolved by the human) |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail: three existing passing tests were mapped as planned tests; remapped as manual criteria | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass: 19 planned tests, all class `assertion` | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 0 | pass: tamper, build, lint, test (`-race`) pass; typecheck and mutation not configured | `verification/gates/green-0-1.json` |

- Changed-line coverage: 0.9231 (threshold 0.8)
- Stability runs: 3, flaky tests: none (19 tests)
- Mutation: not run (not configured)

## Findings by Status

### OPEN

None.

### FIXED

None.

### REFUTED

- f-81e67b54631a (medium, partial-failure): the limiter observer returns the storage error and the router ends the call. Refuted `not-required-by-spec`: this is decision 1 of the plan approved at CP-A and asserted by a locked test; it matches the fail-closed behaviour of the limiter on state.db errors.

### ACCEPTED

- f-57eb4c6ef7f5 (low, scope-creep), accepted by Egor Morozov: `resetFlags` in `internal/research/ratelimit/command.go` lets one command object run twice in one process; no effect on a one-shot CLI process.
- f-399b3a02bd9c (low, missing-test), accepted by Egor Morozov: `outbound-secret-guard#AC-3` and `free-api-rate-limits#AC-1/#AC-2` map to tests that do not exercise fetch or the limiter path; the fetch path is unchanged and covered by the guard and rate-limit suites.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 315 files | CP-B Egor Morozov |

## Residual Risks

- A failing state.db write in the observer fails the routed call (decision 1); equals the fail-closed behaviour of the limiter.
- The session id is visible only through `fetch` output; a stable cross-process id and a `session_id` in the search output are left to the integration bolt (plan decision 4).

## Manual Criteria

Behaviour unchanged by this bolt; checked by the existing suites in the green gate run (all pass):

- `free-api-rate-limits#AC-3`, `free-api-rate-limits#AC-4`, `free-api-rate-limits#EC-1`, `outbound-secret-guard#EC-1`, `observer-plan#PC-7`.
