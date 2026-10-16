---
stage: report
bolt: research-gateway-rate-limits
created: 2026-10-16T01:30:00Z
---

# Verification Report - research-gateway

## Summary

- **Bolt**: research-gateway-rate-limits
- **Base commit**: 0d1e0c53f1d97206cc2b512585b4fd9330fafdd2
- **Reviewed tree**: 94ba84bb538542eca7138d17fe014a2d08683bea (green gate round 1, attempt 1)
- **Rounds**: 2 (extra rounds granted: 0; budget max_rounds 4, max_extra_rounds 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 6 FIXED, 0 REFUTED, 9 ACCEPTED (4 accepted/resolved or covered, 5 deferred with follow-ups; counted by the gate as ACCEPTED)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 12 | 2 | fix | open-load-bearing |
| 2 | ok | ok | ok | 3 | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 80 planned tests, all class `assertion` | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |
| red (findings) | 1 | 1 | 3 | fail: f-b607755a1c03 had no repro test in the traceability block | `verification/gates/red-1-1.json` |
| red (findings) | 1 | 2 | 0 | pass; 6 linked, 2 not-reproduced (f-422f1b2105f3, f-b607755a1c03) | `verification/gates/red-1-2.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.9091 (380 of 418, threshold 0.8); changed-branch coverage: not available in the Go format, threshold skipped
- Stability runs: 3 runs of 121 tests, flaky tests: none
- Mutation: off (not configured)

## Findings by Status

### OPEN

None.

### FIXED

- f-61524fc220c7 (medium, ac-not-met): concurrent waiters waited beyond `max_wait` and were never skipped; repro `contention_test.go::TestLimiter_LateCallerAmongFiveIsSkippedWithRateLimit`, round 1.
- f-5d42f7d7aeb7 (medium): total wait for a slot not bounded under contention; repro `contention_test.go::TestLimiter_TotalWaitStaysWithinMaxWaitUnderContention`, round 1.
- f-aa8e478301ea (low): `max_wait` caps each sleep, not the attempt; repro `contention_test.go::TestLimiter_TotalWaitOfOneAttemptIsBoundedByMaxWait`, round 1.
- f-62de2a4bf116 (low): report day read after the counts; repro `report_hardening_test.go::TestReport_DayIsTheDayOfTheCounts`, round 1.
- f-33b04a656b92 (low): malformed failure row error without provider; repro `report_hardening_test.go::TestTracker_MalformedFailureTimeNamesTheProvider`, round 1.
- f-ea7d71dc2281 (low): `usage --json` emitted C1 control characters; repro `report_hardening_test.go::TestUsageCommand_JSONOutputHasNoRawControlCharacters`, round 1.

### REFUTED

None.

### ACCEPTED

- f-b607755a1c03 (low, accepted): Russian comment lines added to the test files in round 1; guarded by `comments_bilingual_test.go::TestTestFiles_EveryCommentBlockIsBilingual`; approved by Egor Morozov.
- f-422f1b2105f3 (medium, accepted): graph test `internal/app/research_usage_test.go::TestRun_ResearchUsageJSONThroughTheApplication` added and passes; approved by Egor Morozov.
- f-5f5f4f7a18ca, f-90e76d4c61ae (medium, deferred): the CLI session id differs from the server and fetch-log session; follow-up: align the usage session id with the server and fetch-log session at integration.
- f-9233d338352d (medium, deferred): `FailureReason()` and `Observe` are not read by the router yet; follow-up: wire them to the guard hooks at integration.
- f-230a54777a65 (low, deferred): `research search/fetch --json` in `tools/commands.go` writes C1 controls raw; follow-up: apply control-character escaping to search and fetch JSON output.
- f-27c192477e03 (low, deferred): follow-up: test for a waiter that loses a freed slot but can still be served within `max_wait`.
- f-4af2faa1ffbe (low, deferred): follow-up: warn on limit ids without a registered provider.
- f-cf6475d92d48 (info, deferred): follow-up: prune usage rows.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 197 files | CP-B Egor Morozov |
| 2 | amendment | c-1d0b4bae77f9 (test-wrong) | `internal/research/module_test.go` (`usage` added to the expected subcommands) | Egor Morozov |
| 3 | extension | f-33b04a656b92, f-422f1b2105f3, f-5d42f7d7aeb7, f-61524fc220c7, f-62de2a4bf116, f-aa8e478301ea, f-b607755a1c03, f-ea7d71dc2281 | `internal/app/research_usage_test.go`, `ratelimit/{comments_bilingual,contention,report_hardening}_test.go`, comment lines in `ratelimit/{limiter,tracker,usage}_test.go` | gate |

## Residual Risks

- Only the daily quota is shared between processes; the in-memory sliding window is per process, so several clodus processes can exceed a per-second published limit.
- Concurrency limits (arXiv single connection) are not modelled; the Context7 monthly cap is approximated by a daily quota of 32; the DeepWiki default is unpublished and conservative.
- Until the guard hooks are wired at integration, the router records a limiter skip as `rejected` and `last_failure` has no provider failures.
- Provider ids `arxiv`, `github`, `deepwiki`, `context7` must match the adapter ids of the keyless providers bolt (integration point).
- OpenAlex and Crossref are not in the defaults (CP-A decision); a user adds them through `research.limits`.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**, 2 - **Fix now**, 3 - **Accept**, 4 - **Defer** (commands in the bolt type definition).
