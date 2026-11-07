---
stage: report
bolt: integration-suite-hardening-6d7e2dab
created: 2026-11-06T21:10:00Z
updated: 2026-11-07T14:05:40Z
---

# Verification Report - integration-suite

Values quote `aidlc-gate report --bolt integration-suite-hardening-6d7e2dab --json` after green attempt 1-3.
The generated ledger is `review-findings.md`. The coordinator recorded all dispositions and CP-C before completion.

## Summary

- Base commit: `fb66d35d88e31a6950ff8eed3d61c00561c80e78`.
- Reviewed tree: `f3d25b2bb13b249ea42bf04ebe0cebae73a31d95`.
- Phase: reporting; review round 1; one fix pass used of one; no additional review round.
- Findings: 9 total, 2 FIXED, 0 OPEN, 0 REFUTED, 7 ACCEPTED (six deferred, one accepted).
- Last green: exit 0; failing tests, flaky tests and problems are empty.
- Test-stage commit: `1dbf88b9`; implementation and amendment commit: `d7d74ce9`.

## Review and Decisions

Round 1 has security, functional and edge-case outputs with status `ok`; decision `done`, reason `single-round`.
Its historical tally recorded three load-bearing findings. No OPEN load-bearing finding remains after disposition.
CP-A and CP-B were recorded by recommendation with reason `review after bolt end`; the selected
fix pass was approved by Egor Morozov on 2026-11-07. Conflict `c-be31c702bddf` was resolved by the coordinator
as `test-wrong` by recommendation; no open conflict remains. The coordinator recorded the seven finding dispositions
on 2026-11-07 at 14:08:36-37Z and CP-C/report approval by Egor Morozov at 14:08:45Z.

## Gate Results

| Gate | Round | Attempt | Exit | Result |
|------|-------|---------|------|--------|
| red | 0 | 1 | 0 | Planned tests fail for accepted reasons |
| green | 0 | 1 | 3 | Changed branch coverage below threshold |
| green | 0 | 2 | 3 | Pre-existing discover property test failure |
| green | 0 | 3 | 0 | Initial implementation passed |
| red | 1 | 1 | 3 | Vitest async assertion serialization classified as panic |
| red | 1 | 2 | 0 | Both selected findings linked to ordinary failing assertions |
| green | 1 | 1 | 3 | Lint errors in the new locked regression test file |
| green | 1 | 2 | 3 | Same pre-existing discover property test failure |
| green | 1 | 3 | 0 | Tamper, build, typecheck, lint, full tests, stability and coverage passed |

Reports retain their original paths under `verification/gates/<gate>-<round>-<attempt>.json`.
The discover failure is `integrations/specsmd/src/models/cli/discover.test.ts::discover command > any candidate id is rejected exactly when it fails the id pattern (property)`.
The final attempt reports no failing, flaky or unreported tests; three stability reruns passed.
Changed-line coverage is 142/148 (0.9595), threshold 0.8. Changed-branch coverage is 24/27 (0.8889), threshold 0.75.
All 52 changed lines of `topic-suite.ts` are covered. Mutation was skipped because it is not configured.

## Findings by Status

### FIXED

- `f-8c94ceb2df07` and `f-f16c2ae61f49` (high): the committed topic configuration is parsed in memory and
  validated against the repository work tree. Valid absolute roots outside the extraction directory are accepted;
  roots outside the repository parent are rejected. Both selected findings were marked FIXED by the green gate.

### ACCEPTED - recorded coordinator dispositions

- Deferred to blocking `harness-followups-hardening-6d7e2dab`: `f-024b4af89810`, `f-840d38a116ef`,
  `f-6e724cee72c1`, `f-4efb410a1edf`, `f-b86911ba92df`.
- Mandatory correction tracked by the same blocking follow-up: `f-aaf531fd610b`. Its EACCES and EBUSY repro
  evidence is preserved in `f-aaf531fd610b-evidence.md`. Removing temporary extraction incidentally removes those
  failure sites, but this unselected finding was not marked FIXED by the gate; its recorded disposition is deferred.
- Accepted by coordinator: `f-50d09a4f5bf5` (the confidence threshold remains 0.7).

The follow-up was committed by the coordinator on the topic branch as `2f37e65f`; this bolt names it in
`enables_bolts`. The gate stores all seven dispositions as status ACCEPTED and distinguishes deferred from accepted
through the resolution kind. No finding needs a decision or disposition. The two previously identified pre-existing
risks `f-024b4af89810` and `f-840d38a116ef` are now deferred.

## Test Lock Epochs and Amendments

| Epoch | Kind | Evidence | Files |
|-------|------|----------|-------|
| 1 | Initial | CP-B recommendation | 659 |
| 2 | Extension | Selected two findings, red-1-2 | 660 |
| 3 | Amendment | Resolved test-wrong conflict c-be31c702bddf, recommendation | 660 |

The amendment only corrects lint in the new test file while preserving test names, inputs and behavioral checks.
The original locks, red reports and conflict history are preserved. Final tamper check passed.

## Residual Risks and Manual Criteria

No manual criteria. The deferred findings above remain residual risks until the blocking follow-up is complete.
Documentation of the broadened fix-pass rule remains assigned to `guards-docs-sync`. The union merge rule
requires `.gitattributes` on the topic branch and can still require resolving this bolt's own historical run records
when it is first integrated. Historical execution assignments and actual continuation provenance are preserved in
`continuation-execution.md`; no historical usage entry was rewritten.

## CP-C Options

1 - **Approved**: the coordinator recorded six deferrals, one acceptance and the report checkpoint.
2 - **Complete**: run complete-check and the completion script, then commit the completion stage.

The single fix pass has been used. Integration remains the coordinator's responsibility.
