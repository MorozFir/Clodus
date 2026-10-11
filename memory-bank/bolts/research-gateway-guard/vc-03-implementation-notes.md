---
stage: implement
bolt: research-gateway-guard
created: 2026-10-11T12:30:00Z
---

# Implementation Notes - research-gateway

## Summary

The outbound guard is implemented behind the stub signatures: a gitleaks-style secret detector, a lazily built repository
fragment index, a provider policy (local-only, base-URL default, allow-list), the guard that joins them as a router decorator
and a fetch guard, and an audit observer that writes one line per external provider attempt. The router gained the two shared
hooks (failure reason of a decorator error, attempt observers). All locked tests pass with `go test -race ./...`, `go build`,
`go vet` and `golangci-lint run` report nothing, with one exception raised as a conflict (see Conflicts Raised):
`internal/app/research_test.go::TestRun_ResearchWebSearchJSONWithRegisteredProvider` still counts one audit record.

## Files Changed

- [x] `internal/research/guard/secrets.go` - twelve default rules with the ids fixed by the tests (specific rules first, the generic assignment rule last); `Detector.Scan` returns the id of the first rule with a match that no allow-list pattern matches, never the matched text.
- [x] `internal/research/guard/fragments.go` - `GitSource` (`git ls-files -z` with a fixed argument vector and a fixed locale; a directory that is not a repository gives an empty list; `Read` and `Stat` refuse paths outside `Dir` and entries that are not regular files); `Index` (lazy, refreshed on every `Find`, change detection by size and modification time when the source reports them, reuse by content hash, binary and oversized files skipped, reading stops before the total limit; matching on whitespace-normalized text counted in characters, using anchor windows that are extended to the full common run).
- [x] `internal/research/guard/policy.go` - `Policy.Allow` (local-only first, then allow-list) and `IsLocal` (explicit `local_providers`, also empty, decides alone; otherwise the base URL: literal IP classified directly, names through the resolver with a 3 s bound, any non-local address, empty answer, failure, malformed or missing URL means external); registry endpoints read the optional `BaseURL() string` of the enabled provider instances.
- [x] `internal/research/guard/guard.go` - `Violation` (reason, detail, `FailureReason`, `Error`, match with `ErrViolation`); `CheckQuery` (secret scan of `Text`, `Library`, `Version`, then fragment scan of `Text`); `CheckFetch` (local-only, then secret scan of the raw URL and of its leniently percent-decoded form); `Decorator` (policy, then `CheckQuery`).
- [x] `internal/research/guard/observer.go` - audit observer: for an attempt with `Called` true and a provider that is not local writes tool, provider, argument hash (class, provider id, query text, library, version), status (`ok` or the failure reason) and cost on a context detached from cancellation with a 2 s bound; a write error is returned wrapped.
- [x] `internal/research/guard/settings.go` - strict decoding of the `security` section; `local_providers` stays nil when absent.
- [x] `internal/research/guard/module.go` - provides settings, detector (allow-list compiled from `research.guard.secret_allowlist`), index over `GitSource{Dir: "."}` with `research.guard.max_code_fragment`, policy over the registry endpoints, guard and `tools.FetchGuard`; registers the decorator and the audit observer.
- [x] `internal/research/router/router.go` - decorator rejections take the reason from `FailureReason()` (also wrapped; empty or absent stays `rejected`); every attempt, the retry after a rate limit included, is reported to the observers in registration order; an observer error ends the call (wrapped, joined with the call error when both exist); `WithObservers`; `Params` collects the observer group; new reason constant `cancelled`.
- [x] `internal/research/router/observer.go` - `Observer`, `Outcome`, `ObserversGroup`, `ErrInvalidObserver`, `AsObserver` with registration order kept by a sequence number (same mechanism as `AsDecorator`; a nil observer or a wrong constructor fails the build).
- [x] `internal/audit/audit.go` - events with `Provider` carry `provider` and `cost_usd` (also zero); events without it keep the four-field line.
- [x] `internal/research/config/config.go` - `research.guard` defaults (80, empty), validation of `max_code_fragment` (at least 20) and of the allow-list patterns; errors name the key and the index, never the pattern.
- [x] `internal/research/tools/fetchguard.go`, `internal/research/tools/service.go` - optional fetch guard checked before the fetcher; an error with a non-empty `FailureReason()` becomes the tool error `fetch rejected: <reason>`, any other guard error stays internal and wrapped; the rejected call is still audited once with status `error`; `ServiceParams.FetchGuard` is optional.
- [x] `internal/research/module.go` - adds `guard.Module`.

## Decisions

- **Router hooks API (shared with the rate-limits bolt)**: a decorator error may implement `FailureReason() string`; a non-empty value becomes `Failure.Reason`. `router.AsObserver(ctor)` registers a constructor returning `router.Observer` into the group `router.ObserversGroup`; `router.WithObservers(...)` is the option form. An `Observer` receives the context, the `Attempt` (provider descriptor and the query as sent) and an `Outcome` (`Reason` empty when the provider served, `Called` false when a decorator rejected the attempt, `Cost` the estimated cost of a served attempt). Observers run once per attempt, in registration order, after the attempt ended; the retry after a rate limit is a separate attempt. An observer error fails the whole call and stops further attempts. Observers run on the request context; an observer that must persist after cancellation detaches the context itself, as the audit observer does.
- **Cancelled attempts are observed**: when the request context ends after the provider was called, the observers receive `Outcome{Reason: "cancelled", Called: true}` before the context error is returned, so an external call is not lost from the audit; an attempt cut short before the provider was called is not observed.
- **Anchor-window matching**: instead of testing every window of the query against every file, the query is cut into windows of `min-step+1` characters at multiples of `step = min/2`; every verbatim run of `min` characters contains one whole window, and each hit is extended in both directions to the full run. The result equals a test of every position.
- **Total limit with a source that has no size information**: the file is read first and the limit is checked after; with size information the check happens before the read.
- **Unreadable files** (read or stat error) are skipped and not cached, so a transient error is retried by the next query; a list error is returned and is not a verdict (`ErrViolation` does not match).
- **Percent-decoding** of the fetch URL is lenient (valid escapes decoded, malformed ones left), so a malformed escape elsewhere in the URL does not hide a secret.
- **No empty fragment threshold**: an index built with a non-positive length uses 80, so a missing setting cannot turn every query into a hit.

## Deviations

- `router.ReasonCancelled` and the observation of cancelled attempts are additions not named in the plan (see Decisions); behaviour for callers without observers is unchanged.
- `guard.StatSource`, `guard.Resolver`, `guard.ErrNotRegular`, `guard.WithPersistTimeout` and `Policy.LocalOnly()` exist beyond the plan text (the first two were fixed by the test author in `vc-02-test-plan.md`; the others are the consequence of the fetch check and the persist bound).
- Rule patterns of `DefaultRules` are the implementer's choice within the ids fixed by the tests.

## Conflicts Raised

- `c-e78e5541626d`: `internal/app/research_test.go::TestRun_ResearchWebSearchJSONWithRegisteredProvider` asserts exactly one audit record; with `guard.Module` in `research.Module` the external call also writes the per-attempt line required by `local-only-and-audit#AC-2`. Kind: test-wrong (approved by a human beforehand); waiting for the resolution.

## Green Gate

- Last green report: none yet (the gate is run by the orchestrator)
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

- For the rate-limits bolt: register a post-attempt consumer with `router.AsObserver`; a consumer that needs the reason of a rejection reads `Outcome.Reason` (`rate-limited` is a provider outcome, decorator reasons come from `FailureReason()`); a rate-limit decorator should return an error that implements `FailureReason()`.
- Adapters of self-hosted backends should implement `BaseURL() string` so that local-only mode keeps them usable by default.
- With local-only and no enabled provider, `ErrNoProvider` is returned as before; its text does not state `local-only`.
