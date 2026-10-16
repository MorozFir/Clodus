---
stage: report
bolt: research-gateway-guard
created: 2026-10-16T00:00:00Z
---

# Verification Report - research-gateway

Source: `aidlc-gate report --bolt research-gateway-guard --json`; the finding list is in `review-findings.md`.

## Summary

- **Bolt**: research-gateway-guard
- **Base commit**: c7a46fcf75418c724a6303a0bbc134181431fb6e
- **Reviewed tree**: 9c244f47d5398187811d4e6f8504787c3efde662 (green-3-1, lock epoch 6)
- **Rounds**: 4 (extra rounds granted: 2; budget history: max_extra_rounds 1 -> 2 -> 3)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 9 FIXED, 1 REFUTED, 25 ACCEPTED (13 of them deferred)

## Rounds

| Round | Security | Functional | Edge-case | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|----------|---------|
| 1 | ok | ok | ok | 1 | fix | open-load-bearing |
| 2 | ok | ok | ok | 0 | done | clean (later escalated by round 3) |
| 3 | ok | ok | ok | 0 | escalate | decision-needed |
| 4 | ok | ok | ok | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail (136 planned tests failed to build against stubs) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 0 | pass, epoch 2 | `verification/gates/green-0-1.json` |
| red | 1 | 1-2 | 0 | pass | `verification/gates/red-1-*.json` |
| green | 1 | 1 | 0 | pass, epoch 4 | `verification/gates/green-1-1.json` |
| red | 2 | 1 | 0 | pass | `verification/gates/red-2-1.json` |
| green | 2 | 1 | 0 | pass, epoch 5 | `verification/gates/green-2-1.json` |
| red | 3 | 1 | 0 | pass (linked f-1d0db768869e) | `verification/gates/red-3-1.json` |
| green | 3 | 1 | 0 | pass, epoch 6, tree 9c244f47 | `verification/gates/green-3-1.json` |

- Changed-line coverage: 0.8803 (581/660, threshold 0.8); changed-branch coverage: not available in the Go format, threshold skipped
- Stability runs: per project configuration, flaky tests: none
- Mutation: advisory, not run

## Findings by Status

### OPEN

None.

### FIXED

- f-f622643304ed (high): prefixed assignment names - round 2
- f-58b0530bd6eb (medium): unbounded fragment scan - round 2
- f-0942b7799717, f-1e3b952c8e8f, f-7683cae65bd3, f-aac97bd9c236 (low) - round 2
- f-60c0cef7708d, f-b32944c7ee5b (low) - round 3
- f-1d0db768869e (medium): form-encoded `+` spaces in fetch URLs, tests `internal/research/guard/secrets_round4_test.go` - round 4

### REFUTED

- f-4d584df0d571: fetch URL bypasses the fragment guard; refuted in round 1 (fetch URLs are not query text).

### ACCEPTED

Deferred (approved by Egor Morozov):

- f-01d987c69ba6, f-085a516ecda6, f-091c57d0a956: follow-up "guard leak hardening: fix in a dedicated follow-up bolt right after guard (Library field fragment scan, encoded URL bearer token in query text, unneutralised repo file name in fragment reason)". The gate refused `--fix` for these ids ("cannot be selected, it is advisory").
- f-1ce3fb41dd66, f-21b70e151ed8, f-f9b38422b01f, f-d26bd8db84d4: follow-up "guard polish".
- f-933f688dde41, f-ba616226b4a7, f-eee2c13e7f3d: fixed by tests of round 2; ledger entries closed as deferred.
- f-5691edfad89c, f-d4dea6039824: non-UTF-8 source files are not matched by the fragment guard.

Accepted (approved by Egor Morozov):

- f-10a830353d1c, f-9fe1407d50c1, f-d1ca404fb2a1: stale statements in `vc-03-implementation-notes.md` corrected.
- f-174bff6c750f, f-384210d8e9c1, f-3a6f26d2d992, f-580534345fdb, f-5b260c2cd92f, f-9678bf567bf4, f-b5715580929a, f-e0ef3f3a2331, f-e3c2fc58afb2, f-f5881e3bfc7e: low or info, documented limitations or covered by later tests.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | CP-B | Egor Morozov |
| 2 | amendment | c-e78e5541626d | `internal/app/research_test.go` | Egor Morozov |
| 3 | extension | f-0942b7799717, f-1e3b952c8e8f, f-58b0530bd6eb, f-5b260c2cd92f, f-7683cae65bd3, f-9678bf567bf4, f-aac97bd9c236, f-f622643304ed | 8 test files | gate |
| 4 | amendment | c-ea60296c9d3a | `internal/research/guard/guard_test.go` | Egor Morozov |
| 5 | extension | f-60c0cef7708d, f-b32944c7ee5b | `internal/research/guard/fragments_round3_test.go` | gate |
| 6 | extension | f-1d0db768869e | `internal/research/guard/secrets_round4_test.go` | gate |

## Residual Risks

- Verbatim code in the `library` field of a documentation query is not fragment-scanned (f-01d987c69ba6); tracked in the follow-up "guard leak hardening".
- A bearer token inside an encoded URL embedded in query text is not detected (f-085a516ecda6); same follow-up.
- A repository file name in a fragment rejection reason reaches stderr without neutralisation (f-091c57d0a956); same follow-up.
- Non-UTF-8 and UTF-16 source files are not protected by the fragment guard; an edited file with unchanged size and mtime keeps stale index text; submodule files are not indexed.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: `aidlc-gate checkpoint --bolt research-gateway-guard --name report --approved-by <human>`, then `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix now**: one extra round
3 - **Accept**: `aidlc-gate finding accept`
4 - **Defer**: `aidlc-gate finding accept --kind deferred`
