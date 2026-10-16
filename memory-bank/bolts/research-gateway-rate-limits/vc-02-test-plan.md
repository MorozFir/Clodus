---
stage: test
bolt: research-gateway-rate-limits
created: 2026-10-16T12:00:00Z
---

# Test Plan - research-gateway

## Summary

80 test functions in 11 test files (plus the shared helpers `ratelimit/helpers_test.go`), all mapped to criteria, 4 of them property tests
with fixed `math/rand` seeds (no new dependency), 0 manual criteria. Tests are written from the criteria and the CP-A decisions of
`vc-01-plan.md`; every planned test of the "Planned Traceability" table is present (the router observer integration test is replaced by
`TestLimiter_RejectionsRecordLastFailure`; the usage command and the graph test are as planned), and further tests cover the error
branches (database errors with a closed handle and a missing table, ended contexts, invalid settings and bounds, unbound source, empty
session, bad flags, write failure, control characters in text output, hostile provider ids). Subtests are named with literal strings.
All tests are hermetic: temporary directories with a real `state.db`, fake clock and fake sleep, no network. The concurrency tests use
several `state.Open` handles of one directory.

The 9 stub files compile and return zero values or `ErrNotImplemented`. Against the stubs every new test fails by assertion or by the
sentinel (no build error, panic or timeout); all pre-existing tests still pass. The new tests were also run against a throwaway reference
implementation outside the repository (not part of the bolt): all 80 pass, `-race` clean over three runs, 93% statement coverage of
`internal/research/ratelimit`. With that implementation one pre-existing test of another bolt fails: see Conflicts.

## Tests

- `internal/research/ratelimit/tracker_test.go` - quota admission and rejection, persistence across reopen, UTC day change, two stores on one file, concurrent trackers (exact quota), fail-closed on a closed database and a missing table, cancelled context, session id, failure time in UTC, migration (free-api-rate-limits#AC-2, EC-1; ratelimit-plan#PC-2, PC-3, PC-8, PC-10, PC-11) - 18 tests
- `internal/research/ratelimit/limiter_test.go` - sliding window N and N+1, slot expiry, per-provider windows, wait within `max_wait`, skip beyond it, quota unit per admitted attempt, no quota for skipped attempts, context end during wait, uncounted provider, rejections recorded as last failure, database failure rejects, concurrent calls, `Rejection` contract (free-api-rate-limits#AC-1, AC-2; ratelimit-plan#PC-3, PC-4, PC-5, PC-8, PC-9, PC-10) - 16 tests
- `internal/research/ratelimit/router_integration_test.go` - real router with the limiter decorator: fallback on rate limit and quota, wait before serving, storage failure, decorators before every attempt including the retry after HTTP 429 (fx, registration order), second quota unit for the retry (free-api-rate-limits#AC-1, AC-2, AC-3; ratelimit-plan#PC-1, PC-4, PC-8) - 6 tests
- `internal/research/ratelimit/limits_test.go` - `Resolve`: defaults, replacement as a whole, other defaults kept, added provider, unset `max_wait`, invalid values and upper bounds (ratelimit-plan#PC-6, PC-7) - 6 tests
- `internal/research/ratelimit/defaults_test.go` - published values, source per provider, settings form, rendered YAML with source comments (free-api-rate-limits#AC-4) - 5 tests
- `internal/research/ratelimit/usage_test.go` - report fields, sort order and union, null rate, database error, `Observe` (reason, time, empty reason, success keeps failure, error), sum property (provider-usage-report#AC-1; ratelimit-plan#PC-9, PC-10) - 9 tests
- `internal/research/ratelimit/command_test.go` - `usage` command: JSON schema, text table, control characters, `--session`, empty session, bad invocation, default session of the process, unbound source, report and write failures, ended context (provider-usage-report#AC-1; ratelimit-plan#PC-11) - 12 tests
- `internal/research/ratelimit/graph_usage_test.go` - `research usage --json` through an fx graph (state, tools command, router, `ratelimit.Module`) (provider-usage-report#AC-1) - 1 test
- `internal/research/config/limits_test.go` - `research.limits` decoding, unknown keys with the full path, wrong type (ratelimit-plan#PC-6, PC-7) - 3 tests
- `internal/research/tools/subcommands_test.go` - the `research` command collects the subcommand group (optional, constructor dependencies injected) (provider-usage-report#AC-1) - 1 test
- `internal/research/ratelimit_wiring_test.go` - `research.Module` provides limiter, tracker, reporter, decorator, migration and the `usage` subcommand; invalid limits fail the graph; defaults apply without configuration (free-api-rate-limits#AC-1, AC-4; provider-usage-report#AC-1; ratelimit-plan#PC-6) - 3 tests

## Stubs

- `internal/research/ratelimit/limits.go` - `ErrNotImplemented`, `Limit`, `DefaultMaxWait`; `Resolve` returns `ErrNotImplemented`.
- `internal/research/ratelimit/defaults.go` - `DefaultLimits`, `DefaultSources`, `DefaultSettings` return nil; `DefaultConfigYAML` returns `ErrNotImplemented`.
- `internal/research/ratelimit/limiter.go` - reasons, `ErrRateLimit`, `ErrQuota`, `Rejection` (empty text, empty reason, `Is` false), `Limiter` with options; `Decorator` returns a decorator that always returns `ErrNotImplemented`; `Observe` returns `ErrNotImplemented`.
- `internal/research/ratelimit/tracker.go` - `Tracker`, options, `Failure`, `ProviderCounts`; `SessionID` returns ""; `Admit`, `RecordFailure`, `Usage` return `ErrNotImplemented`; `Migration()` returns the zero `state.Migration` (the implementer adds the embedded `migrations/00001_create_usage.sql`).
- `internal/research/ratelimit/usage.go` - report types with JSON tags, `Reporter`; `Report` returns `ErrNotImplemented`.
- `internal/research/ratelimit/command.go` - `ErrNotReady`, `Source` (`NewSource`, `Bind`, `Reporter`), `NewUsageCommand` with the flags `--session` and `--json` whose `RunE` returns `ErrNotImplemented`.
- `internal/research/ratelimit/module.go` - empty `fx.Module`.
- `internal/research/config/config.go` - `LimitSettings` and `Settings.Limits`; the stub tag is `yaml:"-"` so that the key is not decoded yet (the implementer sets `yaml:"limits"`).
- `internal/research/tools/subcommands.go` - `SubcommandsGroup`; `AsSubcommand` returns an empty option.

## Interface decisions made by the test author

- `(*Source).Bind(*Reporter)` is exported (the tests have no fx graph in the command tests); `(*Source).Reporter()` returns `ErrNotReady` when unbound.
- `max_wait_seconds` 0 (unset) resolves to `DefaultMaxWait`; `Limit.MaxWait` 0 given directly to the limiter means no waiting. Defaults of `github`, `context7` and `deepwiki` may carry `max_wait_seconds` 0 or 10 in the settings form; only `arxiv` is fixed at 10.
- `DefaultConfigYAML` may render the fragment with or without the `research:` key above `limits:`; the test accepts both. Comment lines contain the source URL; the DeepWiki comment contains the word "unpublished".
- Resolved limits include the defaults, so the report always lists `arxiv`, `context7`, `deepwiki` and `github` besides registry entries and recorded activity.
- `Tracker.Usage` lists a provider that has only a recorded failure; `requests_today` is the count of the tracker clock's UTC day over all sessions; the day format is `YYYY-MM-DD`; `last_failure.at` is UTC.
- A stored count above a lowered quota is rejected; a rejected attempt stores nothing (neither today's nor the session's count).
- The router cannot read `FailureReason()` yet, so router-level tests assert fallback, calls and the tracker's `last_failure`, not the router's reason string.
- The usage command rejects a positional argument as a usage error (exit 2).

## Conflicts

- `internal/research/module_test.go::TestModule_CLIGroupIsResearch` (bolt research-gateway-routing) asserts that the `research` command has exactly the five subcommands. This bolt adds `usage`, so the test fails once `ratelimit.Module` is registered. It is not edited here (existing test files of other bolts are not touched); it needs a test-wrong amendment at the lock (expect the sixth name `usage`).
- The `deepwiki` source URL (`https://docs.devin.ai/...`) is the published address named by the plan and contains the letters "ai" as part of the host name.

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "free-api-rate-limits#AC-1":
    tests:
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_WaitsForSlotWithinMaxWait"
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_SkipsWithRateLimitBeyondMaxWait"
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_SlidingWindowAllowsNAndBlocksNPlusOne"
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_SlidingWindowSlotsExpireOneByOne"
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_LimitsAreKeptPerProvider"
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_NeverAdmitsMoreThanNInAnyWindowProperty"
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_ConcurrentCallsAdmitNoMoreThanRate"
      - "internal/research/ratelimit/limiter_test.go::TestRejection_ReasonErrorAndSentinels"
      - "internal/research/ratelimit/router_integration_test.go::TestRouter_RateLimitedProviderFallsBackWithReasonRateLimit"
      - "internal/research/ratelimit/router_integration_test.go::TestRouter_WaitingProviderServesAfterTheWait"
      - "internal/research/ratelimit_wiring_test.go::TestModule_ProvidesRateLimiterAndUsageCommand"
  "free-api-rate-limits#AC-2":
    tests:
      - "internal/research/ratelimit/tracker_test.go::TestTracker_AdmitStopsAtQuotaWithReasonQuota"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_QuotaZeroMeansNoDailyQuota"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_StoredCountAboveQuotaIsRejected"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_CountsPersistAcrossReopen"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_ProviderIDsWithSQLMetacharactersRoundTrip"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_YesterdayIsNotCountedToday"
      - "internal/research/ratelimit/tracker_test.go::TestMigration_CreatesUsageTables"
      - "internal/research/ratelimit/router_integration_test.go::TestRouter_QuotaExhaustedProviderFallsBackWithReasonQuota"
  "free-api-rate-limits#AC-3":
    tests:
      - "internal/research/ratelimit/router_integration_test.go::TestRouter_DecoratorsRunBeforeEveryAttemptIncludingRetryAfter429"
      - "internal/research/ratelimit/router_integration_test.go::TestRouter_RetryAfter429ConsumesSecondQuotaUnit"
  "free-api-rate-limits#AC-4":
    tests:
      - "internal/research/ratelimit/defaults_test.go::TestDefaultLimits_PublishedValuesPerProvider"
      - "internal/research/ratelimit/defaults_test.go::TestDefaultLimits_EverySelectedProviderHasASource"
      - "internal/research/ratelimit/defaults_test.go::TestDefaultSettings_MatchDefaultLimits"
      - "internal/research/ratelimit/defaults_test.go::TestDefaultConfigYAML_DecodesToDefaultSettings"
      - "internal/research/ratelimit/defaults_test.go::TestDefaultConfigYAML_NamesSourceOfEachProvider"
      - "internal/research/ratelimit/limits_test.go::TestResolve_NoUserLimitsGivesDefaults"
      - "internal/research/ratelimit_wiring_test.go::TestModule_DefaultLimitsApplyWithoutConfiguration"
  "free-api-rate-limits#EC-1":
    tests:
      - "internal/research/ratelimit/tracker_test.go::TestTracker_ConcurrentTrackersNeverExceedQuota"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_TwoStoresOnOneFileShareCounts"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_ConcurrentAdmissionsEqualQuotaProperty"
  "provider-usage-report#AC-1":
    tests:
      - "internal/research/ratelimit/usage_test.go::TestReport_ListsRequestsTodayAndSessionRateQuotaAndLastFailure"
      - "internal/research/ratelimit/usage_test.go::TestReport_SortedByProviderIDAndIncludesRegistryEntries"
      - "internal/research/ratelimit/usage_test.go::TestReport_DatabaseErrorIsReturned"
      - "internal/research/ratelimit/usage_test.go::TestReport_SumOfRequestsTodayEqualsAdmittedProperty"
      - "internal/research/ratelimit/command_test.go::TestUsageCommand_JSONOutputSchema"
      - "internal/research/ratelimit/command_test.go::TestUsageCommand_TextOutput"
      - "internal/research/ratelimit/command_test.go::TestUsageCommand_TextOutputNeutralisesControlCharacters"
      - "internal/research/ratelimit/command_test.go::TestUsageCommand_ReportFailureIsReturnedWithoutOutput"
      - "internal/research/ratelimit/command_test.go::TestUsageCommand_WriteFailureIsReturned"
      - "internal/research/ratelimit/command_test.go::TestUsageCommand_EndedContextStopsTheReport"
      - "internal/research/ratelimit/command_test.go::TestUsageCommand_UnboundSourceIsNotReady"
      - "internal/research/ratelimit/graph_usage_test.go::TestResearchUsage_ThroughFxGraphReportsStoredCounts"
      - "internal/research/tools/subcommands_test.go::TestResearchCommand_AddsSubcommandsOfGroup"
      - "internal/research/ratelimit_wiring_test.go::TestModule_ProvidesRateLimiterAndUsageCommand"
  "ratelimit-plan#PC-1":
    tests:
      - "internal/research/ratelimit/router_integration_test.go::TestRouter_DecoratorsRunBeforeEveryAttemptIncludingRetryAfter429"
  "ratelimit-plan#PC-2":
    tests:
      - "internal/research/ratelimit/tracker_test.go::TestTracker_ConcurrentTrackersNeverExceedQuota"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_ConcurrentAdmissionsEqualQuotaProperty"
  "ratelimit-plan#PC-3":
    tests:
      - "internal/research/ratelimit/tracker_test.go::TestTracker_NewUTCDayRestartsCount"
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_QuotaRestartsOnNewUTCDay"
  "ratelimit-plan#PC-4":
    tests:
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_RateLimitSkipConsumesNoQuota"
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_AdmittedAttemptConsumesQuotaUnit"
      - "internal/research/ratelimit/router_integration_test.go::TestRouter_RetryAfter429ConsumesSecondQuotaUnit"
  "ratelimit-plan#PC-5":
    tests:
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_ContextEndDuringWaitReturnsContextError"
  "ratelimit-plan#PC-6":
    tests:
      - "internal/research/ratelimit/limits_test.go::TestResolve_RejectsInvalidLimitSettings"
      - "internal/research/config/limits_test.go::TestLoad_LimitsKeyIsDecoded"
      - "internal/research/config/limits_test.go::TestLoad_LimitsEntryWithWrongTypeIsRejected"
      - "internal/research/ratelimit_wiring_test.go::TestModule_InvalidLimitSettingsFailTheGraph"
  "ratelimit-plan#PC-7":
    tests:
      - "internal/research/ratelimit/limits_test.go::TestResolve_UserEntryReplacesDefaultOfSameID"
      - "internal/research/ratelimit/limits_test.go::TestResolve_OtherDefaultsKept"
      - "internal/research/ratelimit/limits_test.go::TestResolve_UnsetMaxWaitUsesDefaultMaxWait"
      - "internal/research/ratelimit/limits_test.go::TestResolve_UserCanAddProviderWithoutDefault"
      - "internal/research/config/limits_test.go::TestLoad_UnknownKeyInLimitEntryIsRejected"
  "ratelimit-plan#PC-8":
    tests:
      - "internal/research/ratelimit/tracker_test.go::TestTracker_ClosedDatabaseFailsClosed"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_UsageAndRecordFailureReportDatabaseErrors"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_CancelledContextAdmitsNothing"
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_DatabaseFailureRejectsTheAttempt"
      - "internal/research/ratelimit/router_integration_test.go::TestRouter_StorageFailureSkipsTheProviderInsteadOfCallingIt"
  "ratelimit-plan#PC-9":
    tests:
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_ProviderWithoutLimitIsCountedOnly"
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_NilLimitsMapCountsEverything"
      - "internal/research/ratelimit/usage_test.go::TestReport_ProviderWithoutLimitHasNullRate"
  "ratelimit-plan#PC-10":
    tests:
      - "internal/research/ratelimit/usage_test.go::TestObserver_RecordsLastFailureReasonAndTime"
      - "internal/research/ratelimit/usage_test.go::TestObserver_EmptyReasonIsIgnored"
      - "internal/research/ratelimit/usage_test.go::TestObserver_SuccessDoesNotClearLastFailure"
      - "internal/research/ratelimit/usage_test.go::TestObserver_DatabaseErrorIsReturned"
      - "internal/research/ratelimit/limiter_test.go::TestLimiter_RejectionsRecordLastFailure"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_FailureKeepsLatestReasonWithUTCTime"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_ProviderWithoutFailureHasNilLastFailure"
  "ratelimit-plan#PC-11":
    tests:
      - "internal/research/ratelimit/command_test.go::TestUsageCommand_SessionFlagSelectsSession"
      - "internal/research/ratelimit/command_test.go::TestUsageCommand_UnknownSessionReportsZero"
      - "internal/research/ratelimit/command_test.go::TestUsageCommand_EmptySessionIsUsageError"
      - "internal/research/ratelimit/command_test.go::TestUsageCommand_BadInvocationIsUsageError"
      - "internal/research/ratelimit/command_test.go::TestUsageCommand_DefaultSessionIsCurrentProcess"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_SessionID"
      - "internal/research/ratelimit/tracker_test.go::TestTracker_NewTrackerFromStoreCountsInTheStore"
properties:
  - { ref: "free-api-rate-limits#AC-1", test: "internal/research/ratelimit/limiter_test.go::TestLimiter_NeverAdmitsMoreThanNInAnyWindowProperty" }
  - { ref: "free-api-rate-limits#EC-1", test: "internal/research/ratelimit/tracker_test.go::TestTracker_ConcurrentAdmissionsEqualQuotaProperty" }
  - { ref: "free-api-rate-limits#AC-2", test: "internal/research/ratelimit/tracker_test.go::TestTracker_ProviderIDsWithSQLMetacharactersRoundTrip" }
  - { ref: "provider-usage-report#AC-1", test: "internal/research/ratelimit/usage_test.go::TestReport_SumOfRequestsTodayEqualsAdmittedProperty" }
extensions:
  "f-61524fc220c7": { tests: ["internal/research/ratelimit/contention_test.go::TestLimiter_LateCallerAmongFiveIsSkippedWithRateLimit"], epoch: 3 }
  "f-5d42f7d7aeb7": { tests: ["internal/research/ratelimit/contention_test.go::TestLimiter_TotalWaitStaysWithinMaxWaitUnderContention"], epoch: 3 }
  "f-aa8e478301ea": { tests: ["internal/research/ratelimit/contention_test.go::TestLimiter_TotalWaitOfOneAttemptIsBoundedByMaxWait"], epoch: 3 }
  "f-422f1b2105f3": { tests: ["internal/app/research_usage_test.go::TestRun_ResearchUsageJSONThroughTheApplication"], epoch: 3 }
  "f-62de2a4bf116": { tests: ["internal/research/ratelimit/report_hardening_test.go::TestReport_DayIsTheDayOfTheCounts"], epoch: 3 }
  "f-33b04a656b92": { tests: ["internal/research/ratelimit/report_hardening_test.go::TestTracker_MalformedFailureTimeNamesTheProvider"], epoch: 3 }
  "f-b607755a1c03": { tests: ["internal/research/ratelimit/comments_bilingual_test.go::TestTestFiles_EveryCommentBlockIsBilingual"], epoch: 3 }
  "f-ea7d71dc2281": { tests: ["internal/research/ratelimit/report_hardening_test.go::TestUsageCommand_JSONOutputHasNoRawControlCharacters", "internal/research/ratelimit/report_hardening_test.go::TestUsageCommand_TextOutputHasNoRawControlCharacters"], epoch: 3 }
```

## Properties

- `free-api-rate-limits#AC-1`: for any limit (N, interval) and any sequence of attempt times, no more than N attempts are admitted in any window of one interval, and an attempt is admitted exactly when fewer than N slots are taken - `internal/research/ratelimit/limiter_test.go::TestLimiter_NeverAdmitsMoreThanNInAnyWindowProperty`; generator: 20 rounds, N in 1..5, interval 1..10 s, 30 attempts with random gaps, fixed seed
- `free-api-rate-limits#EC-1`: for K trackers over one database, quota Q and M >= Q concurrent admissions, exactly Q succeed and the stored count equals Q - `internal/research/ratelimit/tracker_test.go::TestTracker_ConcurrentAdmissionsEqualQuotaProperty`; generator: 6 rounds, K in 1..4, Q in 1..8, M in Q..Q+11, fixed seed
- `free-api-rate-limits#AC-2`: for any provider id (quotes, SQL metacharacters, backslashes, multibyte text) `Admit` stores and reads the count under exactly that id - `internal/research/ratelimit/tracker_test.go::TestTracker_ProviderIDsWithSQLMetacharactersRoundTrip`; generator: 7 adversarial ids and 20 random ids over a metacharacter alphabet, fixed seed
- `provider-usage-report#AC-1`: the sum of `requests_today` over the report equals the number of admitted attempts of the current UTC day - `internal/research/ratelimit/usage_test.go::TestReport_SumOfRequestsTodayEqualsAdmittedProperty`; generator: 5 rounds of 40 attempts over 5 providers (two with quotas), a fifth of them on the previous day, fixed seed

## Manual Criteria

None.

## Extensions

Round 1 -> 2 (lock epoch 3):

- `f-61524fc220c7` (epoch 3): Concurrent waiters wait far beyond max_wait and are never skipped - `internal/research/ratelimit/contention_test.go::TestLimiter_LateCallerAmongFiveIsSkippedWithRateLimit`
- `f-5d42f7d7aeb7` (epoch 3): Total wait for a rate slot is not bounded by max_wait under contention - `internal/research/ratelimit/contention_test.go::TestLimiter_TotalWaitStaysWithinMaxWaitUnderContention`
- `f-aa8e478301ea` (epoch 3): max_wait caps each sleep in takeSlot, not the total wait of an attempt - `internal/research/ratelimit/contention_test.go::TestLimiter_TotalWaitOfOneAttemptIsBoundedByMaxWait`
- `f-422f1b2105f3` (epoch 3): No test runs `research usage` through the application's own graph - `internal/app/research_usage_test.go::TestRun_ResearchUsageJSONThroughTheApplication` (not-reproduced: guards the binding, passes against current code)
- `f-62de2a4bf116` (epoch 3): Report day is read after the counts and can name the next UTC day - `internal/research/ratelimit/report_hardening_test.go::TestReport_DayIsTheDayOfTheCounts`
- `f-33b04a656b92` (epoch 3): One malformed failure row fails the whole usage report without naming the provider - `internal/research/ratelimit/report_hardening_test.go::TestTracker_MalformedFailureTimeNamesTheProvider`
- `f-ea7d71dc2281` (epoch 3): usage --json writes C1 control characters from repository config to the terminal - `internal/research/ratelimit/report_hardening_test.go::TestUsageCommand_JSONOutputHasNoRawControlCharacters`, `internal/research/ratelimit/report_hardening_test.go::TestUsageCommand_TextOutputHasNoRawControlCharacters` (the text-mode test passes against current code and guards the existing behavior)
- `f-b607755a1c03` (epoch 3): English-only inline comments in the new test files - `internal/research/ratelimit/comments_bilingual_test.go::TestTestFiles_EveryCommentBlockIsBilingual` (the RU lines are already added, so it passes against the current files; expect not-reproduced)
