---
stage: plan
bolt: research-gateway-observer-wiring
created: 2026-10-16T12:30:00Z
---

# Plan - research-gateway

## Objective

Wire the failure-reason observer of the limiter into the router (`router.AsObserver` -> `Limiter.Observe`) so that `last_failure`
of the usage report shows the reasons of provider failures and of guard and limiter rejections, and make the session id of
the usage report the same id as the one of the tools service (fetch log, `fetch` output, `validate` default). Covers the
deferred findings f-9233d338352d, f-5f5f4f7a18ca and f-90e76d4c61ae of `research-gateway-rate-limits` on the stories
`free-api-rate-limits`, `provider-usage-report` and `outbound-secret-guard`.

State found in the code (base `47aa74c`):

- The router already hands the reason to the observers: `Outcome.Reason` is the provider reason (`error`, `timeout`,
  `rate-limited`, `quota-exhausted`, `empty`) or, for a decorator rejection (`Called == false`), the value of
  `FailureReason()` of the error (`rejectionReason`, also wrapped; `secret-detected`-class reasons of the guard, `rate-limit`
  and `quota` of the limiter). `internal/research/router/**` therefore needs no behaviour change; what is missing is the
  registration of a consumer: `ratelimit.Module` registers the decorator only, so failures of the provider and of other
  decorators never reach `Limiter.Observe`.
- The usage report uses `Tracker.session` (random, per process, `ratelimit.NewTrackerFromStore`); the tools service uses its own
  random id (`tools.NewService`), printed by `fetch` and used by the fetch log. Two ids per process.

## Criteria

### free-api-rate-limits

- `free-api-rate-limits#AC-1`: **Given** a provider with `rate` N requests per interval, **When** calls exceed it, **Then** they wait up to `max_wait` and otherwise the provider is skipped as by FR-5 with reason `rate-limit`
- `free-api-rate-limits#AC-2`: **Given** a daily `quota` for a provider, **When** it is exhausted, **Then** the provider is skipped with reason `quota` until the next UTC day; counts persist in `.clodus/state.db`
- `free-api-rate-limits#AC-3`: **Given** guard and rate-limit decorators, **When** a provider attempt is retried after HTTP 429, **Then** both decorators run again before the retry
- `free-api-rate-limits#AC-4`: **Given** default config, **When** generated, **Then** it contains the published limits of each free API selected by the decision report
- Edge cases of the story: `free-api-rate-limits#EC-1` two clodus processes share a quota -> counts are updated atomically in state.db

### provider-usage-report

- `provider-usage-report#AC-1`: **Given** calls in the current day and session, **When** `clodus research usage --json` runs, **Then** it lists per provider: requests today, requests this session, configured rate and quota, last failure reason
- Edge cases: `none`

### outbound-secret-guard

- `outbound-secret-guard#AC-1`: **Given** a query containing a string matching a secret rule (gitleaks-style), **When** an external provider would be called, **Then** the call is rejected with reason `secret-detected` and the rule id, without echoing the secret
- `outbound-secret-guard#AC-2`: **Given** a clean query, **When** guarded, **Then** it passes unchanged
- `outbound-secret-guard#AC-3`: **Given** a URL with a secret in its query string, **When** fetched, **Then** it is rejected the same way
- `outbound-secret-guard#EC-1`: false positive on a hash-like token -> documented allow-list pattern in config

This bolt changes behaviour only for `provider-usage-report#AC-1` (the "requests this session" and "last failure reason"
columns). The other criteria are covered by the existing tests of the guard and rate-limit bolts, which must stay green
(no-regression criterion `observer-plan#PC-7`).

### Plan-defined criteria (not in a story file)

Each is traced to a story criterion; they make the deferred findings testable.

- `observer-plan#PC-1` (`provider-usage-report#AC-1`, f-9233d338352d): **Given** a provider that fails an attempt (error, timeout, empty answer, HTTP 429 or quota answer of the provider), **When** the router finishes the call in the application graph (`research.Module`), **Then** `last_failure` of that provider in the usage report holds the reason that the router recorded for the attempt (`Failure.Reason`) and the UTC time of the attempt; a later successful attempt does not clear it
- `observer-plan#PC-2` (`provider-usage-report#AC-1`, `outbound-secret-guard#AC-1`, f-9233d338352d): **Given** the guard rejects an attempt (decorator error with `FailureReason()`), **When** the call ends, **Then** `last_failure` of the provider holds the reason of the guard rejection, taken from the router outcome, not the generic `rejected`; the attempt consumes no rate slot and no quota
- `observer-plan#PC-3` (`provider-usage-report#AC-1`, `free-api-rate-limits#AC-1`, `#AC-2`, f-9233d338352d): **Given** the limiter rejects an attempt (`rate-limit` or `quota`), **When** the router reports the attempt to the observers, **Then** the observer path records the same reason as `last_failure` (the observer is registered by `ratelimit.Module` through `router.AsObserver`; recording it twice - by the decorator and by the observer - leaves one row with that reason)
- `observer-plan#PC-4` (`provider-usage-report#AC-1`): **Given** the observer receives an outcome with an empty reason (served) or with the reason `cancelled` (the request context ended), **Then** nothing is recorded and an earlier `last_failure` stays; **Given** a cancelled request context and a failed attempt, **Then** the reason is still stored (the write runs on a detached, bounded context, as the audit observer does)
- `observer-plan#PC-5` (`provider-usage-report#AC-1`, f-5f5f4f7a18ca, f-90e76d4c61ae): **Given** one application graph, **When** the usage report and the tools service are built, **Then** `Tracker.SessionID()` equals the session id of the service (the value printed as `session_id` by `fetch`, used by the fetch log and by `validate`), non-empty, and it is generated once per graph (two graphs get different ids)
- `observer-plan#PC-6` (`provider-usage-report#AC-1`, f-5f5f4f7a18ca, f-90e76d4c61ae): **Given** attempts routed in one graph, **When** `research usage --session <id>` runs with the id of that graph's service (also from another graph over the same state.db, as a separate CLI process would), **Then** `requests_session` of each provider equals the number of admitted attempts of that session and the report names that session id; without `--session` the session is the one of the running process (unchanged, PC-11 of the rate-limits plan)
- `observer-plan#PC-7` (no regression): the acceptance tests of `research-gateway-guard`, `research-gateway-rate-limits` and `research-gateway-routing` (`internal/research/...`, `internal/app`) pass unchanged

Decisions taken by this plan (for CP-A):

1. **Observer errors**: the observer returns the storage error wrapped (fails the call like the audit observer); a stats write
   happens right after `Admit` of the same attempt, so a failing state.db already stops the attempt before.
2. **`cancelled` is not a provider failure**: the observer skips `ReasonCancelled` (a client abort must not overwrite the
   last real failure) and the empty reason (a served attempt).
3. **One session id per process**: a value type `tools.SessionID` created once (`tools.NewSessionID`, provided by
   `tools.Module`) is consumed by `tools.NewServiceFromParams` and by the tracker constructor of `ratelimit.Module`
   (optional input, so graphs without `tools.Module` keep a generated id). `Tracker`/`Service` keep their options
   (`WithSessionID`).
4. **No new output field**: the visible id is the `session_id` that `fetch` already prints; the search output schema
   (`cli_schema_parity`) is not changed. Making the id visible to searches-only users (a `session_id` field of the search
   output or an environment override for a stable cross-process id) is left to the integration bolt.

## Scope

Profile: `go` (bolt frontmatter override).

- `production_globs`: `cmd/**/*.go`, `internal/**/*.go`, `pkg/**/*.go` (profile defaults); no non-Go production file.
- `test_globs`: `**/*_test.go`, `**/testdata/**`, `**/testutil/**`, `**/testhelpers/**` (profile defaults). New tests:
  `internal/research/ratelimit/observer_test.go`, `internal/research/ratelimit/session_test.go`,
  `internal/research/tools/session_test.go`, `internal/research/observer_wiring_test.go` (package `research_test`, the
  application graph; existing test files of other bolts are not edited).
- `stub_files` (declared in `bolt.md` before `aidlc-gate init`; bodies return zero values or `ErrNotImplemented`):
  - `internal/research/tools/session.go` (new): `type SessionID string`, `NewSessionID() SessionID` (stub returns the empty id),
    `(*Service).SessionID() string` (stub returns `""`).
  - `internal/research/ratelimit/observer.go` (new): `(*Limiter).Observer() router.Observer` (stub returns an observer that
    returns `ErrNotImplemented`).
- Not stubs (existing behaviour changes, tests fail by assertion): `internal/research/ratelimit/module.go` (observer
  registration, tracker constructor with the optional session), `internal/research/tools/service.go`
  (`ServiceParams.Session`, optional), `internal/research/tools/tools.go` (`Module` provides `NewSessionID`).
- Owned paths: `internal/research/router/**` is owned but expected to stay unchanged; `internal/research/module.go` unchanged
  (both modules are already composed).
- Public interfaces touched: `tools.SessionID`, `tools.NewSessionID`, `(*tools.Service).SessionID`,
  `tools.ServiceParams.Session`, `(*ratelimit.Limiter).Observer`, the fx graph of `ratelimit.Module` and `tools.Module`.
  No exported removal; `ratelimit.NewTrackerFromStore` keeps its signature.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `observer-plan#PC-1` | `observer_wiring_test.go::TestWiring_ProviderFailureReasonIsLastFailureInUsageReport`, `ratelimit/observer_test.go::TestLimiterObserver_RecordsProviderFailureReason`, `observer_wiring_test.go::TestWiring_SuccessDoesNotClearLastFailure` | |
| `observer-plan#PC-2` | `observer_wiring_test.go::TestWiring_GuardRejectionReasonIsLastFailure`, `observer_wiring_test.go::TestWiring_GuardRejectionConsumesNoQuota` | secret sample from `internal/research/secretsamples` |
| `observer-plan#PC-3` | `observer_wiring_test.go::TestWiring_LimiterRejectionReasonIsLastFailure`, `ratelimit/observer_test.go::TestLimiterObserver_RecordsRejectionReason` | |
| `observer-plan#PC-4` | `ratelimit/observer_test.go::TestLimiterObserver_IgnoresServedAndCancelledOutcomes`, `ratelimit/observer_test.go::TestLimiterObserver_StoresReasonAfterRequestContextEnds`, `ratelimit/observer_test.go::TestLimiterObserver_StorageErrorIsReturnedWrapped` | |
| `observer-plan#PC-5` | `tools/session_test.go::TestSessionID_IsGeneratedOncePerGraph`, `tools/session_test.go::TestService_SessionIDComesFromTheProvidedValue`, `ratelimit/session_test.go::TestTracker_SessionIDEqualsServiceSessionID`, `ratelimit/session_test.go::TestTracker_WithoutToolsModuleGetsGeneratedSessionID` | |
| `observer-plan#PC-6` | `observer_wiring_test.go::TestWiring_UsageSessionFlagReportsRequestsOfServiceSession`, `ratelimit/session_test.go::TestUsageCommand_SessionOfAnotherGraphIsReported`, `ratelimit/session_test.go::TestUsageCommand_DefaultSessionStaysTheProcessSession` | |
| `observer-plan#PC-7` | existing suites, run by the green gate (`go test -p 2 ./...`) | |
| `provider-usage-report#AC-1` | PC-1 .. PC-6 above | the only story criterion whose behaviour changes |
| `free-api-rate-limits#AC-1`, `#AC-2`, `#AC-3`, `#AC-4`, `#EC-1`, `outbound-secret-guard#AC-1` .. `#AC-3`, `#EC-1` | existing tests of the guard and rate-limit bolts (PC-7) | `AC-1`/`AC-2` reason visibility through PC-3 |

No criterion is `manual`.

## Properties

- `observer-plan#PC-1`: For any sequence of attempt outcomes `(provider id, reason, called)` reported to `Limiter.Observer`,
  the stored `last_failure` of each provider SHALL be the reason of its last outcome whose reason is neither empty nor
  `cancelled` (none if there was no such outcome), and the stored value SHALL never be empty.
- `observer-plan#PC-5`: For any two application graphs, the session ids of their tracker and service SHALL be equal inside
  one graph and different between graphs.

## Security Surface

- Entry points: failure reasons delivered by the router (fixed set of constants and `FailureReason()` strings of decorator
  errors), the `--session` flag (already validated, parameterized SQL).
- Trust boundaries: `FailureReason()` text comes from decorator errors in the process (guard, limiter); the reason is stored
  in `usage_failure` and printed by `research usage` (the text mode neutralises control characters, JSON escapes them). The
  reason of the guard must stay a rule class, never the matched text: the observer stores exactly the reason string and
  nothing else of the attempt.
- Sinks: SQL upsert on state.db (parameterized), `usage` output, the session id (random hex, printed by `fetch`).
- Resource use: one extra bounded write per failed attempt (detached context, 2 s bound).
- Not applicable: network access, secrets handling beyond the above (the query text is never passed to the tracker).

## Loop Budget

- `max_rounds`: 3; `max_extra_rounds`: 1 (project defaults kept).
- Justification: two small wiring changes (one observer, one shared value), about 7 criteria, no network and no new
  dependency; the SQL surface is already reviewed in the rate-limits bolt. A larger budget would not match the size.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `go` | the repository default profile is `ts`; the Go module exists since the skeleton bolt |
| `stub_files` | see Scope | declared in `bolt.md` before `aidlc-gate init` |
| `go test` parallelism | `-p 2` | the host has 7 GB RAM (coordinator instruction); used when running the suites by hand, the gate uses the profile command |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Decisions from the earlier bolts that constrain this one: the router
hook contract of `research-gateway-guard` (`FailureReason()`, `router.AsObserver`, observers run per attempt in registration
order, an observer error ends the call; `vc-03-implementation-notes.md` of that bolt) and the limiter contract of
`research-gateway-rate-limits` (`Rejection`, `Observe`, `RecordFailure` upsert; its `vc-01-plan.md`).
