---
stage: report
bolt: research-report-contract
created: 2026-10-14T17:45:00Z
---

# Verification Report - research-report

## Summary

- **Bolt**: research-report-contract
- **Base commit**: ea1e009a2b0ddc3e75a51e1c37236ba469f784a6
- **Reviewed tree**: f143326e64280b6476171349062a1413818757b5 (green-2-1)
- **Rounds**: 3 (extra rounds granted: 2; `max_extra_rounds` raised 1 -> 2 by Egor Morozov)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 15 FIXED, 1 REFUTED, 14 ACCEPTED (8 accepted, 6 deferred); 0 load-bearing open

## Rounds

| Round | Security | Functional | Edge-case | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|----------|---------|
| 1 | ok | ok | ok | 0 | escalate | decision-needed |
| 2 | ok | ok | ok | 1 | escalate | no-progress |
| 3 | ok | ok | ok | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1-3 | 3, 3, 0 | pass on attempt 3 | `verification/gates/red-0-3.json` |
| green | 0 | 1 | 3 | fail, changed-line coverage 0.747 | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass, coverage 0.8438 | `verification/gates/green-0-2.json` |
| red | 1 | 1-2 | 3, 0 | pass on attempt 2 | `verification/gates/red-1-2.json` |
| green | 1 | 1 | 0 | pass, coverage 0.825 | `verification/gates/green-1-1.json` |
| red | 2 | 1 | 0 | pass | `verification/gates/red-2-1.json` |
| green | 2 | 1 | 0 | pass, coverage 0.831 | `verification/gates/green-2-1.json` |

- Changed-line coverage: 0.831 (821 of 988; threshold 0.8); changed-branch coverage: not available in this format, threshold skipped
- Final test lock epoch: 6, 184 test files

## Findings by Status

### OPEN

None.

### FIXED

15 findings, fixed in rounds 1-3 with repro tests in `review_round1_test.go`, `review_round1_unix_test.go`, `review_round2_test.go` (report, tools, schema): f-b6b2c34bdf99 (medium, symlinked save), f-514e6b60028b, f-563d066d8d4b, f-724a445fd2ac, f-bcd41c0099e1, f-dab4c8a02f3e, f-dfad1c3d5f82, f-f641b22a608e, f-0cc75d5f96ab (medium), f-8b0e3e16290e (medium), f-93635ee5eca4 (medium), f-0991ade8c5cb, f-0ea8fab4e83f, f-2d416b24fbbd, f-74f76b520719. Details: `review-findings.md`.

### REFUTED

- f-4e7431694342: CLI validate --verify without --session; refuted by the gate in round 1.

### ACCEPTED

- accepted: f-6aca329d7630 (local tool with the caller's file authority), f-6c43ce66a4dd (locked-test edits are a direct consequence of the approved CRLF-to-LF reading), f-2fb8c7965385, f-501a825a540c, f-850f2595a8d7, f-7fe8ccb57446, f-b496ed1a0cf3 (resolved; notes corrected)
- deferred: f-3a05a6fbc1b7 (report size cap), f-b3b1f8c778c6 (tests for bare CR in gaps, contradictions and providers), f-255ff10c5b33 (strip UTF-8 BOM in report input), f-9c3c11a321ab (blank value lines survive whitespace trimming), f-bf9f41d05719 (resolve symlinked workspace in absolute locations), f-d2ab64b0ea2a (distinguish unreadable file from file-not-found), f-f44a88cc7e8e (align line-number digits in schema and ParseLocation)
- Approved by Egor Morozov.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | - | CP-B Egor Morozov |
| 2 | amendment | c-feb844a21db2 | `internal/research/fetch/legacy_charset_test.go` | Egor Morozov |
| 3 | extension | 9 round 1 findings | `review_round1*_test.go` (report, tools) | gate |
| 4 | amendment | c-0ad96a4ff943 | `review_round1_test.go` | Egor Morozov |
| 5 | extension | 7 round 2 findings | `review_round2_test.go` (report, schema, tools) | gate |
| 6 | amendment | c-e96db8688c7a (also `markdown_test.go`, see f-6c43ce66a4dd) | `property_test.go` | Egor Morozov |

## Residual Risks

- The fetch-log adapter reports `Truncated=false` until integration with the topic branch; truncated page text is not yet distinguished at runtime.
- Deferred items above are low or info severity and tracked as follow-ups.
- The schema test file `internal/research/schema/review_round2_test.go` sits outside the listed owned paths (new file only).

## Manual Criteria

none

