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

- [x] `internal/research/guard/secrets.go` - thirteen default rules with the ids fixed by the tests (specific rules first, the generic assignment rule last); `Detector.Scan` returns the id of the first rule with a match that no allow-list pattern matches, never the matched text.
- [x] `internal/research/guard/fragments.go` - `GitSource` (`git ls-files -z` with a fixed argument vector and a fixed locale; a directory that is not a repository gives an empty list; `Read` and `Stat` refuse paths outside `Dir` and entries that are not regular files); `Index` (lazy, refreshed on every `Find`, change detection by size and modification time when the source reports them, reuse by content hash, binary and oversized files skipped, reading stops before the total limit; matching on whitespace-normalized text counted in characters: `Index.Find` hashes every window of `minLen` characters of the query and streams each file with a rolling hash, each hit verified by string comparison).
- [x] `internal/research/guard/policy.go` - `Policy.Allow` (local-only first, then allow-list) and `IsLocal` (explicit `local_providers`, also empty, decides alone; otherwise the base URL: literal IP classified directly, names through the resolver with a 3 s bound, any non-local address, empty answer, failure, malformed or missing URL means external); registry endpoints read the optional `BaseURL() string` of the enabled provider instances.
- [x] `internal/research/guard/guard.go` - `Violation` (reason, detail, `FailureReason`, `Error`, match with `ErrViolation`); `CheckQuery` (secret scan of `Text`, `Library`, `Version`, then fragment scan of `Text`); `CheckFetch` (local-only, then secret scan of four forms of the URL: raw, leniently percent-decoded, and both again with `+` read as a space); `Decorator` (policy, then `CheckQuery`).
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
- **Rolling-hash matching**: `Index.Find` hashes every window of `minLen` characters of the query and streams each file with a rolling hash; a hash hit is verified by string comparison, so the result equals a test of every position. `GitSource` lists the whole repository root.
- **Total limit with a source that has no size information**: the file is read first and the limit is checked after; with size information the check happens before the read.
- **Unreadable files** (read or stat error) are skipped and not cached, so a transient error is retried by the next query; a list or index failure in `CheckQuery` is not returned raw: it becomes a `*Violation` with reason `guard-unavailable` (see Round 1 fixes), so `ErrViolation` matches it; only context errors are returned wrapped.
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

## Round 1 fixes

Files changed: `internal/research/guard/{secrets,fragments,guard,observer,module}.go`, new `internal/research/guard/startup.go`, `internal/research/config/config.go`, new `internal/research/secretsamples/secretsamples.go`, `internal/research/module.go`.

Decisions per finding:

- f-f622643304ed and f-933f688dde41, generic secret rules: the name pattern accepts any prefix and suffix around the keywords (`api_key`, `secret`, `token`, `passwd`, `password`). The rule `generic-secret-assignment` keeps quoted values of 20 or more characters. The new rule `generic-secret-unquoted` takes `=`/`:` assignments without quotes (query string, form body, colon form): the value is 20 or more characters of `[A-Za-z0-9_+/=.~-]` and must contain both a letter and a digit, which keeps prose and plain words out. `Rule` gained the optional field `Accept`.
- f-aac97bd9c236, allow-list: a rule marks its secret value with the capture group `secret` (`url-credentials` marks the password, both generic rules mark the value); without the group the whole match is the value. The allow-list is matched against that value only.
- f-58b0530bd6eb, bounded scan: `Index.Find` hashes every window of `max_code_fragment` characters of the query once and streams each indexed file through a rolling hash, verifying a hit by string comparison. The work is linear in the sizes of the files and the query, not their product. The context is checked every 4096 characters, inside a file too. The anchor functions were removed.
- f-eee2c13e7f3d, fail-closed: when the index cannot be built (and the context is alive) `CheckQuery` logs the cause with the guard logger (when set) and returns a `*Violation` with the new reason `guard-unavailable` and no detail. Context errors are still returned wrapped. The module passes the application logger to the guard when one exists (optional in fx).
- f-0942b7799717, subdirectory: `GitSource.List` finds the repository root with `git rev-parse --show-toplevel`, lists with `git ls-files -z` at the root, and `Read`/`Stat` resolve paths from the root cached by the last `List` (package-level cache keyed by `Dir`). Outside a repository the list stays empty.
- f-1e3b952c8e8f, observer: the local classification of the provider runs on `context.WithoutCancel(ctx)`, so a cancelled request keeps a local provider unaudited.
- f-7683cae65bd3: the Russian line of the package comment of `internal/research/module.go` now names the outbound guard.
- f-ba616226b4a7, bounds and startup: `research.guard.max_code_fragment` above 200 is rejected. Allow-list patterns that match the empty string or any value of `secretsamples.Values()` are rejected, by index and without the pattern text. The sample values live in the new package `secretsamples`, which both `config` and tests can import without a cycle (`config` cannot import `guard`). Two samples (the URL password and the generic value) are values, not full matches, so the guard cannot be asserted to detect them standalone; the others are detected by the default rules. `config.DefaultMaxCodeFragment` is exported for the comparison at startup. `newGuard` (module constructor) registers a start hook: when the allow-list is non-empty, the fragment length differs from the default, or `local_only`, `provider_allowlist` or `local_providers` is set, it writes one warn log entry (names of the settings, no pattern text) and one audit entry `research_guard_settings` / `non-default` whose hash covers all guard settings. Default settings write nothing. The hook is registered in the guard constructor, not in an eager invoke, so commands that do not use the guard do not open the audit log.

Deviations from the plan: the guard constructor in the fx module became a parameter-struct function (`newGuard`) instead of `New`; the public `New` is unchanged. One locked test (`TestCheckQuery_FragmentIndexErrorIsReturned`) was amended after conflict c-ea60296c9d3a.

Dependencies added: none.

Verification run: `go build ./...`, `go vet ./...`, `golangci-lint run ./...` (0 issues), `go test -race -count=1 ./...` (all packages pass).

## Round 3 fixes

Files changed: `internal/research/guard/fragments.go`, `internal/research/guard/guard.go`, this document.

Decisions per finding:

- f-60c0cef7708d, invalid UTF-8 at the end of a file: the end of the compared window in `queryWindows.occursIn` is now computed from the width actually consumed by the scan of the text (decoded at the current position, one byte for an invalid byte) instead of the encoded length of the replacement character. The window can no longer end past the file text, for any byte sequence.
- f-b32944c7ee5b, no repository: `GitSource.List` still returns an empty list outside a repository, and now records that fact per `Dir`; `GitSource.NoRepository` and `Index.NoRepository` (the latter asks the source through an optional method) expose it. `Guard.CheckQuery` writes one warn entry through the guard logger the first time a query finds nothing and the index reports no repository; later queries write nothing (a once-guard in `Guard`). Without a logger nothing is written. The behavior of the check is unchanged: the query passes.
- f-9fe1407d50c1, notes: the rule count is thirteen and the index failure is described as a `*Violation` with reason `guard-unavailable`.

Dependencies added: none.

## Round 4 fixes

Files changed: `internal/research/guard/guard.go`, this document.

- `CheckFetch` scans four forms of the URL: raw, leniently percent-decoded, and both again after `+` is replaced by a space. The replacement happens before percent-decoding, so `%2B` still yields `+` and base64 secrets containing `+` are still matched in the `+`-preserving forms. A form-encoded `Bearer+<token>` or a PEM header with `+` in the query is now detected.

Dependencies added: none.
