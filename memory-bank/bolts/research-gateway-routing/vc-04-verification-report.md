---
stage: report
bolt: research-gateway-routing
created: 2026-10-10T14:40:00Z
---

# Verification Report - research-gateway

Source: `aidlc-gate report --bolt research-gateway-routing --json`; the finding list is in `review-findings.md`.

## Summary

- **Bolt**: research-gateway-routing
- **Base commit**: 0b1bc361787025e256b5623f043f9399759a299e
- **Reviewed tree**: 7bb0a7ebffadee8f19f12ea7fa60b280668fddb6 (last passing green gate, round 2, `green-2-1.json`)
- **Rounds**: 3 (extra rounds granted: 1)
- **Last decision**: round 3 `escalate` (`decision-needed`, then `no-progress`: LB(3)=1, LB(2)=0; no extra round left), resolved by a human decision to complete the bolt with the load-bearing finding deferred to a follow-up bolt; after that `decide` returned `done` (`clean`)
- **Findings**: 5 OPEN, 11 FIXED, 2 REFUTED, 9 ACCEPTED (27 total; 0 critical, 0 high, 5 medium, 20 low, 2 info)

## Rounds

| Round | Security | Functional | Edge-case | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|----------|---------|
| 1 | ok | ok | ok | 2 | fix | open-load-bearing |
| 2 | ok | ok | ok | 0 | done | clean |
| 3 | ok | ok | ok | 0 (after deferral) | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail (stability, dynamic subtest names; conflict c-be6959ba2628) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail (changed-line coverage 0.7942 < 0.8) | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 0 | pass, changed-line coverage 0.8723 | `verification/gates/green-0-3.json` |
| red | 1 | 1, 2 | 0 | pass (findings mode) | `verification/gates/red-1-1.json`, `red-1-2.json` |
| green | 1 | 1 | 0 | pass, changed-line coverage 0.876 | `verification/gates/green-1-1.json` |
| red | 2 | 1 | 0 | pass (findings mode) | `verification/gates/red-2-1.json` |
| green | 2 | 1 | 0 | pass, changed-line coverage 0.8826 | `verification/gates/green-2-1.json` |

- Changed-line coverage (last green): 0.8826 (threshold 0.8)
- Mutation: advisory, not run

## Findings by Status

### OPEN (low, advisory)

- f-091c57d0a956: fetch error text from a remote TLS certificate reaches stderr unneutralized (`internal/app/app.go:128`)
- f-22aa834588c5: UTF-8 rune trimming applied to other encodings drops a whole character at the limit (`fetch.go:232`)
- f-79860ef563e5: stale statement in the test plan about resolver errors - corrected in `vc-02-test-plan.md` (step 9), ledger entry stays OPEN
- f-87be9f02d55a: f-173e052f6478 tests missing from the traceability extensions - added to `vc-02-test-plan.md`, ledger entry stays OPEN
- f-dc316d66cea0: `safe` turns the CR of CRLF plain text into a visible replacement on every line (`commands.go:203`)

### FIXED

11 findings fixed in rounds 1 and 2 (repro tests in lock epochs 3 and 5); see `review-findings.md`.

### REFUTED

2 findings; grounds in `review-findings.md`.

### ACCEPTED

Deferred to the follow-up bolt `research-gateway-fetch-charset` (approved by Egor Morozov; reason: verification loop budget exhausted, `no-progress`):

- f-75967623a111 (medium): `fetch.go` `toUTF8` trusts the windows-1252 fallback of `charset.DetermineEncoding`; an undeclared UTF-8 body with an ASCII first KiB is re-decoded and returned/logged as mojibake. Trigger: `Content-Type: text/plain` without charset, body `strings.Repeat("a", 1100) + " Очередь сообщений"`. Expected: original text.
- f-fc2c1da09f64 (medium): same defect for HTML without meta charset and with a head longer than 1 KiB before the first non-ASCII character; content hash and fetch log row are affected.
- f-d12c814b5dde (medium): `extract.go:40` `readability.FromReader` runs chardet on already converted UTF-8 text; an English page declared `utf-8` with 1 to 3 multibyte characters is decoded again as windows-1252 ("café" becomes "cafÃ©"). Expected: no second decoding.
- f-b9b91c41c875 (low) and f-bd6e8e50a72e (low): decoded text longer than `MaxBytes` is cut while `Truncated=false` and `Complete=true`. Approved semantics (reading B): `Truncated=true` whenever the returned text is incomplete. Ledger kind is `accepted` with a rationale that predates the deferral decision; the actual disposition is the follow-up bolt.
- Approved charset order for the follow-up: a declared charset (Content-Type, BOM, meta) wins; an undeclared body that is entirely valid UTF-8 stays UTF-8; only otherwise a legacy charset is sniffed. Required fixture: undeclared UTF-8 page whose first KiB is pure ASCII and later text is Cyrillic.
- f-173e052f6478 (low, accepted): a credential lookup error disables the provider as `credential-error` with a warning; startup continues.
- f-16a98f9597e3 (info, deferred): attempt timeout relies on the adapter honouring its context.
- f-90beec38dd90 (low, deferred): provider error discarded after classification and never logged.
- f-ff11c4d79c65 (info, deferred): fetched page text returned without an untrusted-data marker.

### Pre-existing

Carried over from clodus-skeleton-foundation and not touched here: f-2c9faa38a0cf (`app.Run` builds the fx graph twice). Resolved by this bolt: f-0dbcd0d52c66 (in-flight calls on stdin close, for research tools), f-c71c12af1fe6, f-d57d919614d0.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | - | CP-B Egor Morozov |
| 2 | amendment | c-be6959ba2628 (test-wrong) | `internal/research/fetch/policy_test.go` | Egor Morozov |
| 3 | extension | 9 findings | 7 test files | gate |
| 4 | amendment | c-e4ad9df7c4ed (test-wrong) | `internal/research/provider/registry_test.go` | Egor Morozov |
| 5 | extension | f-a1245683673b, f-f808a0cba721 | 3 test files | gate |

## Residual Risks

- Undeclared UTF-8 pages and UTF-8 pages with few multibyte characters can be returned as mojibake by `fetch` (f-75967623a111, f-fc2c1da09f64, f-d12c814b5dde). Tracked in `research-gateway-fetch-charset`; the dependent bolts research-gateway-guard and later must not rely on the exact text of such pages until it lands.
- Text cut after decoding is reported as complete (f-b9b91c41c875, f-bd6e8e50a72e). Tracked in the same bolt.
- Open low findings above are advisory.

## Accepted Extra Test Files

Test files outside the owned paths, accepted at CP-C by Egor Morozov:

- `cmd/clodus/research_e2e_test.go`
- `internal/app/research_test.go`

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt research-gateway-routing --name report --approved-by <human>`, then `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix now**: not available, no extra round left
3 - **Accept** / 4 - **Defer** remaining OPEN low findings
