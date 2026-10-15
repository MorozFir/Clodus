---
stage: plan
bolt: research-gateway-rate-limits
created: 2026-10-10T19:55:00Z
---

# Plan - research-gateway

## Objective

Deliver client-side rate limits and daily quotas for the free public APIs of the `research` module (package
`internal/research/ratelimit`, a router decorator plus a state.db tracker), the published free limits as defaults, and the
provider usage report `clodus research usage [--session ID] --json`. Covers stories `free-api-rate-limits` and
`provider-usage-report`. The router hooks of bolt `research-gateway-guard` (`FailureReason()` on a decorator error, `router.AsObserver`) are not
consumed through imports: the limiter is an independent decorator on the routing bolt's interface with a plain `Observe`
method, and the coordinator wires both at integration (decision of 2026-10-15). The topic branch is merged once before the
gate is initialised.

## Criteria

### free-api-rate-limits

- `free-api-rate-limits#AC-1`: **Given** a provider with `rate` N requests per interval, **When** calls exceed it, **Then** they wait up to `max_wait` and otherwise the provider is skipped as by FR-5 with reason `rate-limit`
- `free-api-rate-limits#AC-2`: **Given** a daily `quota` for a provider, **When** it is exhausted, **Then** the provider is skipped with reason `quota` until the next UTC day; counts persist in `.clodus/state.db`
- `free-api-rate-limits#AC-3`: **Given** guard and rate-limit decorators, **When** a provider attempt is retried after HTTP 429, **Then** both decorators run again before the retry
- `free-api-rate-limits#AC-4`: **Given** default config, **When** generated, **Then** it contains the published limits of each free API selected by the decision report
- `free-api-rate-limits#EC-1`: two clodus processes share a quota -> counts are updated atomically in state.db

### provider-usage-report

- `provider-usage-report#AC-1`: **Given** calls in the current day and session, **When** `clodus research usage --json` runs, **Then** it lists per provider: requests today, requests this session, configured rate and quota, last failure reason
- Edge cases: `none`

### Plan-defined criteria (not in a story file)

These make the story criteria precise or cover the carry-over items of the coordinator brief. Each is traced to a story
criterion.

- `ratelimit-plan#PC-1` (`free-api-rate-limits#AC-3`): **Given** a provider that answers HTTP 429 once and then succeeds, **When** the router retries, **Then** the rate-limit decorator is evaluated before the first attempt and again before the retry (two evaluations, two admitted requests), in registration order after the guard decorator
- `ratelimit-plan#PC-2` (`free-api-rate-limits#EC-1`): **Given** several `Tracker` values (as two processes) over one state.db and a quota Q, **When** they take requests concurrently, **Then** exactly Q requests are admitted in total and the stored count never exceeds Q
- `ratelimit-plan#PC-3` (`free-api-rate-limits#AC-2`): **Given** an exhausted quota, **When** the UTC day changes, **Then** the provider is admitted again and today's count restarts at 0; the previous day's count stays stored
- `ratelimit-plan#PC-4` (`free-api-rate-limits#AC-1`, `#AC-2`): **Given** an attempt skipped for `rate-limit`, **Then** it consumes no quota; **Given** an attempt admitted by the rate limiter, **Then** it consumes one quota unit, including the retry after HTTP 429
- `ratelimit-plan#PC-5` (`free-api-rate-limits#AC-1`): **Given** a context that ends while the decorator waits for a slot, **Then** the context error is returned (the router ends the call) and the provider is not recorded as skipped
- `ratelimit-plan#PC-6` (`free-api-rate-limits#AC-1`, `#AC-2`): **Given** limit settings with `rate <= 0`, `interval_seconds <= 0`, negative `max_wait_seconds` or negative `quota`, **When** the limits are resolved, **Then** an error naming the provider id and the key is returned and the application does not start
- `ratelimit-plan#PC-7` (`free-api-rate-limits#AC-4`): **Given** `research.limits` in the user configuration, **When** limits are resolved, **Then** a provider id present there replaces the default entry of that id as a whole and other defaults stay; unknown keys inside an entry are rejected by the strict section decoder
- `ratelimit-plan#PC-8` (`free-api-rate-limits#AC-2`): **Given** a failing state.db (closed or erroring), **When** the quota is checked, **Then** the attempt is rejected with an error (fail closed, no unlimited requests) and the error text contains no query text
- `ratelimit-plan#PC-9` (`provider-usage-report#AC-1`): **Given** a provider without a configured limit, **When** it serves requests, **Then** it is admitted without restriction and appears in the report with its counts and no rate and quota
- `ratelimit-plan#PC-10` (`provider-usage-report#AC-1`): **Given** the observer receives an attempt outcome with a failure reason, **Then** the report shows that reason and its UTC timestamp as `last_failure` for the provider (also for failures of other decorators and of the provider itself, from any process); a later success does not clear it; a provider with no failure has `last_failure: null`
- `ratelimit-plan#PC-11` (`provider-usage-report#AC-1`): **Given** `--session` is not set, **Then** "this session" is the session id of the running process (a fresh CLI process reports 0); `--session ID` reports the counts of that session id; an empty explicit `--session` is a usage error

## Scope

Profile: `go` (bolt frontmatter override).

- `production_globs`: `cmd/**/*.go`, `internal/**/*.go`, `pkg/**/*.go` (profile defaults); plus the non-Go owned file
  written by the implementer: `internal/research/ratelimit/migrations/00001_create_usage.sql`.
- `test_globs`: `**/*_test.go`, `**/testdata/**`, `**/testutil/**`, `**/testhelpers/**` (profile defaults). Tests live next
  to the code in `internal/research/ratelimit/*_test.go`; the shared helpers `internal/research/testutil/**` are not
  edited (not owned): ratelimit tests open the state database with their own helper in a `_test.go` file.
- `stub_files` (declared in `bolt.md` before `aidlc-gate init`; bodies return zero values or `ErrNotImplemented`):
  - `internal/research/ratelimit/{limits,defaults,limiter,tracker,usage,command,module}.go`
  - `internal/research/config/config.go` (new `Limits` field and `LimitSettings` type)
  - `internal/research/tools/subcommands.go` (new file: the fx group of extra subcommands)
- Not stubs (existing behaviour changes, tests fail by assertion): `internal/research/tools/commands.go` (the command group
  adds the subcommands of the group), `internal/research/module.go` (`ratelimit.Module` registration).
- Owned-path extensions approved by the coordinator for the developer (2026-10-10), reasons recorded next to each path in
  `bolt.md`: `internal/research/config/config.go`, `internal/research/tools/commands.go`,
  `internal/research/tools/subcommands.go`, `internal/research/module.go`. `internal/research/router/**` is NOT owned: the
  hooks come from `research-gateway-guard`. `go.mod`/`go.sum` are not touched (no new dependency: the limiter is a
  sliding window written on the standard library).

### Public interfaces (names are the contract the test author starts from; the stubs fix the final signatures)

`internal/research/config` (package `config`, imported as `rconfig`):

- `LimitSettings{Rate int "rate"; IntervalSeconds int "interval_seconds"; MaxWaitSeconds int "max_wait_seconds"; Quota int "quota"}`
  and `Settings.Limits map[string]LimitSettings "limits"` (keyed by provider id). `Quota` 0 means no daily quota.

`internal/research/ratelimit` (package `ratelimit`):

- Reasons: `ReasonRateLimit = "rate-limit"`, `ReasonQuota = "quota"`. `Rejection{Reason string}` implements `error` and
  `FailureReason() string` (the method the router reads from a decorator error, delivered by the guard bolt);
  `errors.Is(err, ErrRateLimit)` / `ErrQuota` match.
- `Limit{Rate int; Interval time.Duration; MaxWait time.Duration; Quota int}`; `DefaultMaxWait = 10 * time.Second`.
- `DefaultLimits() map[string]Limit` and `DefaultSources() map[string]string` (provider id -> URL of the published limit);
  ids `arxiv`, `openalex`, `crossref`, `github`, `deepwiki`, `context7` (see Default limits). `DefaultSettings()
  map[string]rconfig.LimitSettings` is the same data in configuration form; `DefaultConfigYAML() ([]byte, error)` renders the
  `research.limits` section with a comment line per provider naming the source (this is "default config, when generated";
  the installer bolt writes it into the file).
- `Resolve(settings rconfig.Settings) (map[string]Limit, error)`: defaults overlaid by `settings.Limits` (PC-6, PC-7).
- `Tracker`: `NewTracker(db *sql.DB, opts ...TrackerOption) *Tracker`; options `WithTrackerClock(func() time.Time)`,
  `WithSessionID(string)` (default a random id generated once); `(*Tracker).SessionID() string`;
  `(*Tracker).Admit(ctx, providerID string, quota int) error` (one atomic upsert: increments today's and the session's
  counts and returns `*Rejection{ReasonQuota}` when `quota > 0` and today's count already equals the quota; a database error
  is returned wrapped, PC-8); `(*Tracker).RecordFailure(ctx, providerID, reason string) error`;
  `(*Tracker).Usage(ctx, session string) ([]ProviderCounts, error)`;
  `ProviderCounts{Provider string; RequestsToday int; RequestsSession int; LastFailure *Failure}`;
  `Failure{Reason string "reason"; At time.Time "at"}`. `Migration() state.Migration` (module `research_ratelimit`, embedded
  `migrations/*.sql`, tables `usage_daily(day, provider, requests)`, `usage_session(session_id, day, provider, requests)`,
  `usage_failure(provider, reason, at)`); `NewTrackerFromStore(*state.Store) *Tracker`.
- `Limiter`: `NewLimiter(limits map[string]Limit, t *Tracker, opts ...LimiterOption) *Limiter`; options `WithClock`,
  `WithSleep(func(ctx, time.Duration) error)`; `(*Limiter).Decorator() router.Decorator`: for the attempt's provider id, take
  a slot of the sliding window (wait up to `MaxWait` for the oldest slot to expire, otherwise return
  `*Rejection{ReasonRateLimit}` without waiting), then `Tracker.Admit` with the quota. A provider with no limit goes to
  `Admit(ctx, id, 0)` (counted only). `(*Limiter).Observe(ctx, providerID, reason string) error` records the failure reason of an attempt through
  `Tracker.RecordFailure` (no-op for an empty reason). The limiter does not import guard code and does not depend on
  `router.Observer`: the hooks of the guard bolt (`FailureReason()` on a decorator error; `router.AsObserver` receiving the
  context, `Attempt` and `Outcome{Reason, Called, Cost}`, `Reason == ""` on success) are not in the topic branch yet. Two
  consequences, both resolved by the coordinator at integration: (1) `Rejection` already implements `FailureReason()`, so the
  router takes the reason `rate-limit`/`quota` from it once the guard hooks exist (until then the router records `rejected`);
  (2) the decorator records its own rejections with `RecordFailure` directly (so `last_failure` for `rate-limit` and `quota`
  works without the observer), while failures of the provider itself and of other decorators reach `Observe` only after the
  integration adapter `router.AsObserver(func(l *Limiter) router.Observer {...})` is added (one constructor in
  `module.go`, outside this bolt's tests). PC-10 tests call `Observe` and the decorator directly.
- `Report{Day string "day"; Session string "session"; Providers []ProviderUsage "providers"}`;
  `ProviderUsage{Provider string "provider"; RequestsToday int "requests_today"; RequestsSession int "requests_session";
  Rate *RateInfo "rate"; Quota int "quota"; LastFailure *Failure "last_failure"}` with `RateInfo{Requests int "requests";
  IntervalSeconds int "interval_seconds"}` (`rate` is `null` and `quota` is 0 without a configured limit; providers sorted by id;
  the set is the union of registry entries, configured limits and recorded activity).
  `(*Reporter).Report(ctx, session string) (Report, error)`; `NewReporter(t *Tracker, limits map[string]Limit, reg *provider.Registry)`.
- `Source` (late-bound holder of the `Reporter`, same pattern as `tools.Source`; bound when fx builds it, `ErrNotReady`
  otherwise) and `NewUsageCommand(src *Source) *cobra.Command`: `usage [--session ID] [--json]`; `--json` prints the report
  on one line on stdout, without it a short table; usage errors exit 2.
- `Module = fx.Module("research-ratelimit", ...)`: provides the tracker, limiter and reporter, `router.AsDecorator` for the
  limiter, `state.AsMigration(Migration)`, and the usage command into the group of
  `tools.SubcommandsGroup`.

`internal/research/tools`:

- `SubcommandsGroup = "clodus.research.subcommands"` and `AsSubcommand(ctor any) fx.Option` (new file `subcommands.go`);
  `NewCommandFromSource` collects the group (optional) and adds each `*cobra.Command` to the `research` group.

### Default limits

Defaults are the published free limits (access date 2026-10-10). A provider id is the id of the adapter that the keyless
providers bolt registers; a mismatch is an integration point checked at CP-C.

| Provider id | Rate | Daily quota | Source and note |
|---|---|---|---|
| `arxiv` | 1 request / 3 s, `max_wait` 10 s | none | https://info.arxiv.org/help/api/tou.html: "make no more than one request every three seconds, and limit requests to a single connection at a time" |
| `openalex` | 100 / 1 s | 100 (keyless search budget) | https://help.openalex.org/how-to-use-the-api/rate-limits-and-authentication: more than 100 requests per second returns 429; https://help.openalex.org/access/example-costs: daily free budget without a key $0.10 = 100 searches (1000 searches with a free key; raised by a user override) |
| `crossref` | 1 / 1 s | none | https://www.crossref.org/blog/announcing-changes-to-rest-api-rate-limits/: public pool, list requests 1 per second, concurrency 1 (polite pool with `mailto`: 3 per second, a user override) |
| `github` | 10 / 60 s | none | https://docs.github.com/en/rest/search/search: unauthenticated search 10 requests per minute (30 per minute authenticated; code search 10 per minute and needs authentication) |
| `context7` | 60 / 60 s | 32 | https://context7.com/plans: Free plan 1000 API calls per month (then 20 bonus calls per day); no per-minute limit is published (the 60 / 60 s rate is a conservative unpublished default). The monthly cap is expressed as a daily quota of 32 (32 x 31 = 992 < 1000); the monthly counter is not tracked |
| `deepwiki` | 60 / 60 s | none | https://docs.devin.ai/work-with-devin/deepwiki-mcp: free, no authentication, **no limit is published**. The default is a conservative client-side value, marked unpublished in the generated comment |

Decision of 2026-10-10 (coordinator for the developer): the values above are approved, including the Context7 daily
conversion and the unpublished DeepWiki default. Semantic Scholar is excluded (requirements clarification 13).

## Planned Traceability

Test ids have the form `<file>::<full test name>`, files under `internal/research/ratelimit/` unless noted. Subtests are
named statically (no dynamic names) so the stability gate can re-run them.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `free-api-rate-limits#AC-1` | `limiter_test.go::TestLimiter_WaitsForSlotWithinMaxWait`, `limiter_test.go::TestLimiter_SkipsWithRateLimitBeyondMaxWait`, `limiter_test.go::TestLimiter_SlidingWindowAllowsNAndBlocksNPlusOne`, `router_integration_test.go::TestRouter_RateLimitedProviderFallsBackWithReasonRateLimit` | fake clock and sleep |
| `free-api-rate-limits#AC-2` | `tracker_test.go::TestTracker_AdmitStopsAtQuotaWithReasonQuota`, `tracker_test.go::TestTracker_CountsPersistAcrossReopen`, `router_integration_test.go::TestRouter_QuotaExhaustedProviderFallsBackWithReasonQuota` | real state.db in a temp dir |
| `free-api-rate-limits#AC-3` | `router_integration_test.go::TestRouter_DecoratorsRunBeforeEveryAttemptIncludingRetryAfter429`, `router_integration_test.go::TestRouter_RetryAfter429ConsumesSecondQuotaUnit` | guard-like and rate-limit decorators registered with `router.AsDecorator`; order checked |
| `free-api-rate-limits#AC-4` | `defaults_test.go::TestDefaultLimits_PublishedValuesPerProvider`, `defaults_test.go::TestDefaultLimits_EverySelectedProviderHasASource`, `defaults_test.go::TestDefaultConfigYAML_DecodesToDefaultSettings`, `defaults_test.go::TestDefaultConfigYAML_NamesSourceOfEachProvider` | the six ids of the decision report |
| `free-api-rate-limits#EC-1` | `tracker_test.go::TestTracker_ConcurrentTrackersNeverExceedQuota`, `tracker_test.go::TestTracker_TwoStoresOnOneFileShareCounts` | goroutines and two `state.Open` of one directory |
| `ratelimit-plan#PC-1` | covered by `free-api-rate-limits#AC-3` tests above | |
| `ratelimit-plan#PC-2` | `tracker_test.go::TestTracker_ConcurrentTrackersNeverExceedQuota` | |
| `ratelimit-plan#PC-3` | `tracker_test.go::TestTracker_NewUTCDayRestartsCount` | fake clock across 23:59:59 / 00:00:00 UTC |
| `ratelimit-plan#PC-4` | `limiter_test.go::TestLimiter_RateLimitSkipConsumesNoQuota`, `limiter_test.go::TestLimiter_AdmittedAttemptConsumesQuotaUnit` | |
| `ratelimit-plan#PC-5` | `limiter_test.go::TestLimiter_ContextEndDuringWaitReturnsContextError` | |
| `ratelimit-plan#PC-6` | `limits_test.go::TestResolve_RejectsInvalidLimitSettings` (static subtests: zero rate, zero interval, negative max wait, negative quota), `config/limits_test.go::TestLoad_LimitsKeyIsDecoded` | in `internal/research/config` for the key |
| `ratelimit-plan#PC-7` | `limits_test.go::TestResolve_UserEntryReplacesDefaultOfSameID`, `limits_test.go::TestResolve_OtherDefaultsKept`, `config/limits_test.go::TestLoad_UnknownKeyInLimitEntryIsRejected` | |
| `ratelimit-plan#PC-8` | `tracker_test.go::TestTracker_ClosedDatabaseFailsClosed` | |
| `ratelimit-plan#PC-9` | `limiter_test.go::TestLimiter_ProviderWithoutLimitIsCountedOnly`, `usage_test.go::TestReport_ProviderWithoutLimitHasNullRate` | |
| `ratelimit-plan#PC-10` | `usage_test.go::TestObserver_RecordsLastFailureReasonAndTime`, `usage_test.go::TestObserver_SuccessDoesNotClearLastFailure`, `limiter_test.go::TestLimiter_RejectionsRecordLastFailure` | |
| `provider-usage-report#AC-1` | `usage_test.go::TestReport_ListsRequestsTodayAndSessionRateQuotaAndLastFailure`, `usage_test.go::TestReport_SortedByProviderIDAndIncludesRegistryEntries`, `command_test.go::TestUsageCommand_JSONOutputSchema`, `command_test.go::TestUsageCommand_TextOutput`, `graph_usage_test.go::TestResearchUsage_ThroughFxGraphReportsStoredCounts` (fx graph with the state module, the research tools command and `ratelimit.Module`) | |
| `ratelimit-plan#PC-11` | `command_test.go::TestUsageCommand_SessionFlagSelectsSession`, `command_test.go::TestUsageCommand_EmptySessionIsUsageError`, `command_test.go::TestUsageCommand_DefaultSessionIsCurrentProcess` | |
| wiring | `tools/subcommands_test.go::TestResearchCommand_AddsSubcommandsOfGroup`, `internal/research/ratelimit_wiring_test.go::TestModule_ProvidesRateLimiterAndUsageCommand` | new test files only; existing test files of other bolts are not edited |

No criterion is `manual`.

## Properties

- `free-api-rate-limits#AC-1`: For any limit (N, interval) and any sequence of attempt times, the limiter SHALL admit no more than N attempts in any window of one interval (property test over generated sequences with a fake clock).
- `free-api-rate-limits#EC-1`: For any number of trackers K >= 1 over one database, any quota Q >= 1 and any number of concurrent admissions M >= Q, the number of admissions that succeed SHALL equal Q and the stored count SHALL equal Q.
- `free-api-rate-limits#AC-2`: For any provider id (arbitrary UTF-8, including quotes and SQL metacharacters), `Admit` SHALL store and read back the count under exactly that id (parameterized SQL).
- `provider-usage-report#AC-1`: For any set of recorded requests, the sum of `requests_today` over the report SHALL equal the number of admitted attempts of the current UTC day.

## Security Surface

- Entry points: `research.limits` of `.clodus/config.yaml` (local, user-controlled), the CLI flag `--session`, provider ids
  that come from adapters and configuration keys.
- Trust boundaries: configuration and flags to the limiter and the SQL layer; state.db shared by several clodus processes
  of the same user (a corrupted or hostile row must not panic or admit unlimited requests).
- Sinks: SQL statements on state.db (all parameterized; no identifier interpolation), JSON and text output of the usage
  command (provider ids and failure reasons printed - the text mode neutralises control characters as the research
  commands do), the structured log of the tracker (never a query text).
- Resource use: the wait of the decorator is bounded by `max_wait`; a hostile `max_wait` in the configuration is capped by
  the validation (upper bounds: `interval_seconds` and `max_wait_seconds` <= 86400, `rate` <= 1_000_000).
- Not applicable: secrets and credentials (the limiter never sees them), network access (no network in tests or code).

## Loop budget

- `max_rounds`: 4; `max_extra_rounds`: 1 (project defaults are 3 and 1).
- Justification: two stories, 15 criteria, one concurrency criterion (atomic shared quota in SQLite across processes), a
  SQL surface and a sliding-window timing component; the guard bolt with a comparable surface needed four rounds. No
  network and no new dependency keep the risk of an extra round low.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `go` | the repository default profile is `ts`; the Go module exists since the skeleton bolt |
| `loop` | `max_rounds` 4, `max_extra_rounds` 1 | see Loop budget |
| `stub_files` | see Scope | declared in `bolt.md` before `aidlc-gate init` |

All loop limits and thresholds follow `memory-bank/verification.yaml` (`max_rounds` 3, changed-line coverage 0.8). The first
test set must cover the error branches (changed-line coverage >= 0.8 without end-to-end subprocess tests).

## Domain Model

Not applicable (no domain rules beyond the criteria).

## Prior Decisions

- `memory-bank/standards/decision-index.md` does not exist; no recorded decision constrains the bolt.
- Coordinator decisions of 2026-10-10 (approved by the developer): router hooks only from `research-gateway-guard`; scope
  extensions `config.go`, `tools/commands.go` + `tools/subcommands.go`, `module.go`; default limits as in the table; "this
  session" is the process session id with a `--session` override.
- Previous bolt (`research-gateway-routing`): decorators run inside the single-attempt function, so the retry after HTTP 429
  runs them again (implementation notes, "Decorators and retries"); `router.AsDecorator` keeps registration order; the
  decorator error is recorded as reason `rejected` until the guard bolt adds `FailureReason()`.
- Lessons applied: statically named subtests; formatting and lint of tests before the lock; changed-line coverage in the first
  test set; the late-bound holder pattern for commands built before the storage exists.

## Open Follow-ups Carried Out of Scope

- Adapter `router.AsObserver` -> `(*Limiter).Observe` and the effect of `FailureReason()` on router failure records: wiring at integration with `research-gateway-guard`.
- Cross-process sharing of the in-memory rate window (only the daily quota is shared; per-process windows can exceed a
  published per-second limit when several processes run at once) - residual risk for CP-C.
- Concurrency limits (arXiv single connection, Crossref concurrency) are not modelled.
- The Context7 monthly counter is approximated by the daily quota of 32.
