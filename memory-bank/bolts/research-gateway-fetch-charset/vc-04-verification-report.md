---
stage: report
bolt: research-gateway-fetch-charset
created: 2026-10-11T00:10:00Z
---

# Verification Report - research-gateway

Source: `aidlc-gate report --bolt research-gateway-fetch-charset --json`; findings in `review-findings.md`.

## Summary

- **Bolt**: research-gateway-fetch-charset
- **Base commit**: 874448d64d197a781b4a859ea35719f8b5b21ab5
- **Reviewed tree**: 0ddac5f021fd9f8de00765fbf002acedfd898d96
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 5 OPEN (4 low/info advisory, 1 pre-existing), 2 FIXED, 1 REFUTED, 1 ACCEPTED (deferred)

## Rounds

| Round | Security | Functional | Edge-case | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|----------|---------|
| 1 | ok | ok | ok | 0 | escalate | decision-needed |
| 2 | ok | ok | ok | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail: 13 planned tests passed (class passed) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 3 | fail: stability, flaky `html`, `plain_text` (helper-created subtests) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass, changed-line coverage 0.88 | `verification/gates/green-0-2.json` |
| red (findings) | 1 | 1 | 0 | pass | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass, changed-line coverage 0.9444 | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.9444 (threshold 0.8)
- Mutation: advisory, not run

## Findings by Status

### OPEN (advisory, no load-bearing)

- `f-175d000f1329` low: implementation notes claim a windows-1252 fallback for unlisted charsets (documentation).
- `f-c8e620acf09e` low: sniff window starting at a lone symbol byte ties and picks windows-1251.
- `f-dad5830feb38` low: traceability block omits the declared-charset and ISO-8859-1 guard tests (passing guards stay out of the block by plan).
- `f-8994dfb37a10` info: `sniffSample` comment outdated.
- `f-5ae779b3fcb2` low, pre-existing: cut inside a GB18030 four-byte or ISO-2022-JP escape leaves residue.

### FIXED

- `f-3c72f2a7232e` medium: `charsetParam` index drift/panic. Tests: `charset_round1_test.go` (meta invalid bytes, case-expanding letter, property). Round 1.
- `f-57764475dfa8` medium: sniffing limited to first 32 KiB. Test: `TestFetch_UndeclaredLegacyTextAfterLongASCIIHeadIsSniffed`. Round 1.
- Deferred findings of research-gateway-routing f-75967623a111, f-d12c814b5dde, f-fc2c1da09f64, f-b9b91c41c875, f-bd6e8e50a72e: repro tests in `charset_undeclared_test.go`, `charset_declared_test.go`, `truncation_flag_test.go`; all fail before and pass after.

### REFUTED

- `f-a5fc5e9a0885`: stray non-UTF-8 byte sends a UTF-8 page to sniffing; matches the approved charset order.

### ACCEPTED

- `f-1a5221cd0290` (deferred, Egor Morozov): replacement-encoding labels. Follow-up: treat replacement-encoding labels as undeclared.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 178 | CP-B Egor Morozov |
| 2 | amendment | c-cbc03bb3a611 (test-wrong, static subtest names) | `charset_undeclared_test.go` | Egor Morozov |
| 3 | extension | f-3c72f2a7232e, f-57764475dfa8 | `charset_round1_test.go` | gate |

## Residual Risks

- Open advisory findings above; unlisted legacy charsets (GBK, Big5, EUC-KR) are decoded only when declared.
- `tools/service.go` is edited by a parallel bolt (guard); the Truncated line is one line.

## Manual Criteria

none
