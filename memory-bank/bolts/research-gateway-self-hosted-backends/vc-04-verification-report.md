---
stage: report
bolt: research-gateway-self-hosted-backends
created: 2026-10-15T23:00:00Z
---

# Verification Report - research-gateway

Source: `aidlc-gate report --bolt research-gateway-self-hosted-backends --json`. The finding list is in `review-findings.md`.

## Summary

- **Bolt**: research-gateway-self-hosted-backends
- **Base commit**: 27b5a041633652b5f3247bd4aedec2dd02f2739b
- **Reviewed tree**: 5a2f23a51512b8678b8b1f1d3637e3e9e4b38c07 (last passing green gate, round 1 attempt 1)
- **Rounds**: 2 (extra rounds granted: 1; effective max_rounds 4)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 5 FIXED, 0 REFUTED, 5 ACCEPTED (4 accepted, 1 deferred)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 8 | 1 | escalate | decision-needed |
| 2 | ok | ok | ok | 2 | 0 | done | clean |

Round 2 followed `resume --extra-round --fix` (selected: f-89b4a6fe3125, f-c050fdb3c01d, f-6a88a9364233, f-63b314c37db7, f-8da4152b1743, f-b9e83c9eaae4), approved by Egor Morozov. The round 2 decision was first `escalate` (no-progress) for the residual low findings; the dispositions below were recorded and `decide` then returned `done`.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 37 planned tests, class assertion | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; changed-line coverage 0.7419 < 0.8 | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass; changed-line coverage 0.9481 | `verification/gates/green-0-2.json` |
| red (findings) | 1 | 1 | 3 (command exit; the report list shows ok) | fail; problem: finding f-6a88a9364233 has no repro test of this lock epoch in the traceability block | `verification/gates/red-1-1.json` |
| red (findings) | 1 | 2 | 0 | pass; linked 6, confirmed f-6a88a9364233, f-8da4152b1743, f-c050fdb3c01d, not-reproduced none | `verification/gates/red-1-2.json` |
| green | 1 | 1 | 0 | pass; changed-line coverage 0.929 | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.929 (threshold 0.8); changed-branch coverage: not available in the go coverprofile format (threshold skipped)
- Stability runs and flaky tests: none reported (`flaky_tests` empty)
- Mutation (advisory): not run (no tool configured)

## Findings by Status

### OPEN

None.

### FIXED

- f-89b4a6fe3125 (medium): final URL with a host name was not checked by the policy; repro `extension_test.go::TestLocalExtract_FinalURLHostNameResolvingToNonPublicIsRefused`, `TestLocalExtract_FinalURLLocalhostNameRefusedByDefault`; fixed in round 1 extra round.
- f-63b314c37db7 (low after tally): truncated, oversized or timed-out body reported as missing JSON format; repro `TestSearXNG_BrokenBodyIsNotReportedAsBadFormat`.
- f-8da4152b1743 (low): same defect in `Check`; repro `TestCheck_BrokenBodyIsNotMisconfigured`.
- f-b9e83c9eaae4 (low): Retry-After seconds overflowed `time.Duration`; repro `TestSearXNG_429RetryAfterOverflowIsCapped`.
- f-6a88a9364233 (low): `Extract` doc comment claimed resolution that did not exist; linked to the f-89b4 repro tests.

### REFUTED

None.

### ACCEPTED

- f-aed154d337c6 (low, accepted): same root as f-89b4a6fe3125, resolved by its fix; approved by Egor Morozov.
- f-c050fdb3c01d (low, accepted): address policy of `LocalExtract` runs after the fetch; the dial-time policy of the fetcher is the enforcing control; approved by Egor Morozov.
- f-9b2a013f8bf0 (low, accepted): same point as f-c050fdb3c01d; approved by Egor Morozov.
- f-e4c0b425609e (info, accepted): empty query is rejected upstream by the router and tools layers; approved by Egor Morozov.
- f-dd999936baa3 (info, deferred): `Check` reports ok for a JSON answer without a `results` key; follow-up: stricter SearXNG health probe in `research-installer-setup`; approved by Egor Morozov.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 197 files | CP-B Egor Morozov |
| 2 | extension | f-63b314c37db7, f-6a88a9364233, f-89b4a6fe3125, f-8da4152b1743, f-b9e83c9eaae4, f-c050fdb3c01d | `internal/research/fetch/backends/extension_test.go` | gate (additive) |

## Residual Risks

- `LocalExtract` applies the address policy to the final URL after the fetch has finished (f-c050fdb3c01d, f-9b2a013f8bf0); enforcement happens at connection time inside `fetch.Fetcher` (`PublicOnly` by default). A caller that passes a fetcher with a permissive policy gets only the post-fetch consistency check.
- A host name resolved by `LocalExtract` after the fetch can differ from the address the fetcher dialed (DNS change between the two lookups); the dial-time check remains authoritative.
- `Check` accepts any JSON object as a working JSON format (f-dd999936baa3, deferred to `research-installer-setup`).
- The configuration wiring (`internal/research/config/config.go`, `internal/research/module.go`) is outside the owned paths and is not part of this bolt; `backends.Module` takes a `SearXNGSettings` value and must be wired by the coordinator or `research-installer-setup`.
- Retry-After cap of 24 hours and the 4 MiB response bound are implementation choices, not story requirements.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt research-gateway-self-hosted-backends --name report --approved-by <human>`, then `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix now**: one extra round for listed findings (no extra round left: raise the budget first)
3 - **Accept**: `aidlc-gate finding accept --kind accepted`
4 - **Defer**: `aidlc-gate finding accept --kind deferred --follow-up <text>`
