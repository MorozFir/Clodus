---
stage: report
bolt: research-gateway-keyless-providers
created: 2026-10-16T01:30:00Z
---

# Verification Report - research-gateway

Source: `aidlc-gate report --bolt research-gateway-keyless-providers --json`; findings in `review-findings.md`.

## Summary

- **Bolt**: research-gateway-keyless-providers
- **Base commit**: 78c3d7905be098522cf3c79acef6e5ea4a88f64b
- **Reviewed tree**: 7ac59c1a9cda73c6e57d6a8b09dbcd25eaf59012
- **Rounds**: 2 (extra rounds granted: 1; effective max_rounds 4)
- **Last decision**: done (clean)
- **Findings**: 10 total: 3 OPEN (low/info, advisory), 2 FIXED, 2 REFUTED, 3 ACCEPTED (2 deferred)

## Rounds

| Round | Security | Functional | Edge-case | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|----------|---------|
| 1 | ok | ok | ok | 0 | escalate | decision-needed |
| 2 | ok | ok | ok | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass: 41 planned tests, class assertion | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass, changed-line coverage 0.8048 | `verification/gates/green-0-1.json` |
| red (findings) | 1 | 1 | 0 | pass: f-62506fdd36ee, f-b53a4bf950a2 linked; f-afef7866bb2b not reproduced | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass, changed-line coverage 0.8195 | `verification/gates/green-1-1.json` |

- Mutation: advisory, not run.

## Criteria Verdicts (functional verifier, round 2)

All of `keyless-baseline-providers#AC-1` to `#AC-5` and `#EC-1` are compliant. No manual criteria.

## Findings by Status

### OPEN (advisory, no load-bearing)

- `f-afef7866bb2b` low, not-reproduced: no test observed the `free.Module` wiring; test `TestModule_RegistersFreeProviders` added in extension epoch 4 passes. Needs closing disposition.
- `f-21905e4aab0e` low: Context7 API key is not trimmed before it becomes the bearer header.
- `f-b2b95818d5ae` info: `Retry-After` seconds are converted to a `Duration` without an upper bound.

### FIXED

- `f-62506fdd36ee` (reported medium): arXiv error entry returned as a result. Tests: `TestArxiv_ErrorEntryIsProviderFailure`, `TestArxiv_EmptyTextRejectedBeforeRequest`. Round 1.
- `f-b53a4bf950a2` low: non-http result URLs accepted. Tests: `TestArxiv_NonHTTPSchemeLinkSkipped`, `TestContext7_NonHTTPSchemeSourceSkipped`. Round 1.

### REFUTED

- `f-a47ceea6a648`, `f-e5c4f7838c2b`: not required by the specification.

### ACCEPTED

- `f-1d04db025654` (accepted, Egor Morozov): the embedded default order equals the decision report; the generator belongs to research-installer-setup.
- `f-7edd5411336b` (deferred, Egor Morozov): follow-up "MCP response byte cap".
- `f-9a19ff177487` (deferred, Egor Morozov): follow-up "keyless providers polish: interleave repository and code items in github-search".

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 200 | CP-B Egor Morozov |
| 2 | amendment | c-b7fbe3888fac (test-wrong, hang server did not read the request body) | `internal/research/providers/free/contract_test.go` (lock record; the change is in `helpers_test.go`) | Egor Morozov |
| 3 | amendment | c-49585f0fcf2e (test-wrong, registry now holds the free providers) | `internal/research/module_test.go` | Egor Morozov |
| 4 | extension | f-62506fdd36ee, f-afef7866bb2b, f-b53a4bf950a2 | `findings_round1_test.go`, `module_free_test.go` | gate |

## Residual Risks

- Open advisory findings above and the two deferred findings.
- `github-search` code results can be dropped when repository results fill the page (f-9a19ff177487).
- `TestModule_RegistersFreeProviders` takes about 10 s when the host keychain is probed.

## Manual Criteria

none
