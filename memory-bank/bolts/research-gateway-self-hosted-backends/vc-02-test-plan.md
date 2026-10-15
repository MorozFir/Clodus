---
stage: test
bolt: research-gateway-self-hosted-backends
created: 2026-10-16T09:00:00Z
---

# Test Plan - research-gateway

## Summary

43 test functions (87 with subtests) in 7 test files plus one helper file in `internal/research/fetch/backends/`, 4 of them property tests
with fixed `math/rand` seeds (no extra dependency), 0 manual criteria. Tests are written from the criteria of `vc-01-plan.md`, the story
and the decision report (sections 4, 5, 9). All tests are hermetic: loopback `httptest` servers only, a closed loopback port for the
unreachable case, no network, no live SearXNG. The router tests use the real `router.Router` and `provider.NewStaticRegistry` (through
`testutil.NewRegistry`) with a recording sleep, and assert the `Failures` list.

Recorded SearXNG responses in `internal/research/fetch/backends/testdata/`: `search_success.json` (three results), `search_empty.json`
(no results, one unresponsive engine), `search_mixed_urls.json` (valid, empty, relative, `javascript:` and `ftp:` URLs), `html_instead_of_json.html`
(the page SearXNG serves when the json format is off).

Interface details the plan left open and that the tests fix (the stubs declare them): `StatusOK` / `StatusMisconfigured` / `StatusUnreachable` /
`StatusError` as the `Health.Status` values (strings `ok`, `misconfigured`, `unreachable`, `error`); `PageFetcher` (`Fetch(ctx, rawURL)`);
`WithPolicy(fetch.Policy) ExtractOption`; `DefaultExtraction` is a string constant equal to `LocalExtractID`; `ErrNotLocal` for a public
base URL, `ErrMisconfigured` for an empty, host-less, credentialed or non-http(s) base URL, `ErrBadResponse` for a body that is not the
expected JSON; SearXNG HTTP 429 maps to `*provider.RateLimitError` with `Retry-After` (seconds) or zero; the response body is bounded
(a 64 MiB stream must fail and must not be drained).

Against the stubs every test fails by assertion or by `ErrNotImplemented` (no build error, panic or timeout) and no test passes.

## Tests

- `internal/research/fetch/backends/searxng_test.go` - mapping of URL, title, snippet and provider id from a recorded response, empty result, HTTP 500/503/404, request shape (path, `format=json`, escaped query, category per class), limit, dropped results without an http(s) URL, descriptor, malformed JSON, bounded body, HTTP 429 with `Retry-After`, no parameter injection through the query text. AC-1, AC-2.
- `internal/research/fetch/backends/searxng_route_test.go` - real router over SearXNG plus a fallback: 429 retried once and recorded as `rate-limited`, `Retry-After` honoured, unreachable recorded as `error`, empty recorded as `empty`, healthy SearXNG serves. AC-2, AC-1.
- `internal/research/fetch/backends/health_test.go` - `Check` statuses: ok, misconfigured (HTTP 403, HTML instead of JSON), unreachable, error, actionable message (`search.formats`, `json`, no response body). AC-3.
- `internal/research/fetch/backends/defaults_test.go` - exact default order of the decision report, copy semantics, valid class keys, local extraction. AC-4.
- `internal/research/fetch/backends/local_extract_test.go` - final URL checked by the policy (private, loopback, link-local, mapped, unspecified), non-http(s) final URL, public final URL keeps all fetch fields, text and `Truncated` from the fetcher, fetch error, real fetcher over `httptest` with a redirect, default policy is public-only. EC-1, extraction.
- `internal/research/fetch/backends/searxng_local_test.go` - guard decision: public literal base URL refused, loopback and private accepted, `AllowPublic`, bad scheme, empty and credentialed URL, redirect not followed. Guard decision.
- `internal/research/fetch/backends/property_test.go` - four property tests (see Properties).
- `internal/research/fetch/backends/helpers_test.go` - fixtures and server helpers, no tests.

## Stubs

- `internal/research/fetch/backends/errors.go` - package doc and the sentinels `ErrNotImplemented`, `ErrNotLocal`, `ErrMisconfigured`, `ErrBadResponse`.
- `internal/research/fetch/backends/searxng.go` - `SearXNGSettings`, `SearXNGOption`, `NewSearXNG` (returns `ErrNotImplemented`), `*SearXNG` with `Descriptor` (zero value), `Search` (returns `ErrNotImplemented`), `Check` (status `error`), `Health`, status constants, `SearXNGID`.
- `internal/research/fetch/backends/local_extract.go` - `LocalExtractID`, `PageFetcher`, `Extractor`, `LocalExtract`, `ExtractOption`, `WithPolicy`, `NewLocalExtract`; `Extract` returns `ErrNotImplemented`.
- `internal/research/fetch/backends/defaults.go` - `DefaultOrder` (returns nil), `DefaultExtraction` (empty constant).

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "self-hosted-extraction-backends#AC-1":
    tests:
      - "internal/research/fetch/backends/searxng_test.go::TestSearXNG_SuccessMapsURLTitleSnippetProvider"
      - "internal/research/fetch/backends/searxng_test.go::TestSearXNG_EmptyResultIsEmptyResponse"
      - "internal/research/fetch/backends/searxng_test.go::TestSearXNG_HTTPErrorsAreErrors"
      - "internal/research/fetch/backends/searxng_test.go::TestSearXNG_RequestShape"
      - "internal/research/fetch/backends/searxng_test.go::TestSearXNG_LimitCapsItems"
      - "internal/research/fetch/backends/searxng_test.go::TestSearXNG_DropsResultsWithoutHTTPURL"
      - "internal/research/fetch/backends/searxng_test.go::TestSearXNG_Descriptor"
      - "internal/research/fetch/backends/searxng_test.go::TestSearXNG_MalformedJSONIsBadResponse"
      - "internal/research/fetch/backends/searxng_test.go::TestSearXNG_OversizedBodyIsBounded"
      - "internal/research/fetch/backends/searxng_test.go::TestSearXNG_QueryCannotInjectParameters"
      - "internal/research/fetch/backends/searxng_route_test.go::TestRoute_SearXNGServesWhenHealthy"
      - "internal/research/fetch/backends/property_test.go::TestSearXNG_PropertyAtMostLimitHTTPURLsAndProvider"
      - "internal/research/fetch/backends/property_test.go::TestSearXNG_PropertyKeepsBackendOrder"
  "self-hosted-extraction-backends#AC-2":
    tests:
      - "internal/research/fetch/backends/searxng_route_test.go::TestRoute_SearXNG429FallsBackAndRecordsRateLimited"
      - "internal/research/fetch/backends/searxng_route_test.go::TestRoute_SearXNGUnreachableFallsBackAndRecordsError"
      - "internal/research/fetch/backends/searxng_route_test.go::TestRoute_SearXNGRetryAfterHonoured"
      - "internal/research/fetch/backends/searxng_route_test.go::TestRoute_SearXNGEmptyRecordsEmpty"
      - "internal/research/fetch/backends/searxng_test.go::TestSearXNG_429ReturnsRateLimitErrorWithRetryAfter"
  "self-hosted-extraction-backends#AC-3":
    tests:
      - "internal/research/fetch/backends/health_test.go::TestCheck_OKWhenJSONEnabled"
      - "internal/research/fetch/backends/health_test.go::TestCheck_MisconfiguredWhenJSONForbidden"
      - "internal/research/fetch/backends/health_test.go::TestCheck_MisconfiguredWhenHTMLInsteadOfJSON"
      - "internal/research/fetch/backends/health_test.go::TestCheck_UnreachableWhenConnectionRefused"
      - "internal/research/fetch/backends/health_test.go::TestCheck_ErrorWhenServerFails"
      - "internal/research/fetch/backends/health_test.go::TestCheck_MessageIsActionable"
  "self-hosted-extraction-backends#AC-4":
    tests:
      - "internal/research/fetch/backends/defaults_test.go::TestDefaultOrder_EqualsDecisionReport"
      - "internal/research/fetch/backends/defaults_test.go::TestDefaultOrder_ReturnsCopy"
      - "internal/research/fetch/backends/defaults_test.go::TestDefaultOrder_ClassKeysAreValidClasses"
      - "internal/research/fetch/backends/defaults_test.go::TestDefaultExtraction_IsLocal"
      - "internal/research/fetch/backends/property_test.go::TestDefaultOrder_PropertyEqualsReportAndIsolatedFromMutation"
  "self-hosted-extraction-backends#EC-1":
    tests:
      - "internal/research/fetch/backends/local_extract_test.go::TestLocalExtract_FinalURLFromBackendIsCheckedByPolicy"
      - "internal/research/fetch/backends/local_extract_test.go::TestLocalExtract_NonHTTPFinalURLRejected"
      - "internal/research/fetch/backends/local_extract_test.go::TestLocalExtract_AllowedFinalURLPassesAndKeepsFetchFields"
      - "internal/research/fetch/backends/local_extract_test.go::TestLocalExtract_DefaultPolicyIsPublicOnly"
      - "internal/research/fetch/backends/local_extract_test.go::TestLocalExtract_ReturnsTextAndTruncatedFromFetcher"
      - "internal/research/fetch/backends/local_extract_test.go::TestLocalExtract_FetchErrorPropagates"
      - "internal/research/fetch/backends/local_extract_test.go::TestLocalExtract_RealFetcherExtractsHTML"
      - "internal/research/fetch/backends/property_test.go::TestLocalExtract_PropertyNonPublicFinalURLIsRefused"
properties:
  - { ref: "self-hosted-extraction-backends#AC-1", test: "internal/research/fetch/backends/property_test.go::TestSearXNG_PropertyAtMostLimitHTTPURLsAndProvider" }
  - { ref: "self-hosted-extraction-backends#AC-1", test: "internal/research/fetch/backends/property_test.go::TestSearXNG_PropertyKeepsBackendOrder" }
  - { ref: "self-hosted-extraction-backends#AC-4", test: "internal/research/fetch/backends/property_test.go::TestDefaultOrder_PropertyEqualsReportAndIsolatedFromMutation" }
  - { ref: "self-hosted-extraction-backends#EC-1", test: "internal/research/fetch/backends/property_test.go::TestLocalExtract_PropertyNonPublicFinalURLIsRefused" }
extensions:
  "f-89b4a6fe3125": { tests: ["internal/research/fetch/backends/extension_test.go::TestLocalExtract_FinalURLHostNameResolvingToNonPublicIsRefused", "internal/research/fetch/backends/extension_test.go::TestLocalExtract_FinalURLHostNameResolvingToPublicPasses", "internal/research/fetch/backends/extension_test.go::TestLocalExtract_FinalURLLocalhostNameRefusedByDefault"], epoch: 2 }
  "f-6a88a9364233": { tests: ["internal/research/fetch/backends/extension_test.go::TestLocalExtract_FinalURLHostNameResolvingToNonPublicIsRefused", "internal/research/fetch/backends/extension_test.go::TestLocalExtract_FinalURLLocalhostNameRefusedByDefault"], epoch: 2 }
  "f-c050fdb3c01d": { tests: ["internal/research/fetch/backends/extension_test.go::TestLocalExtract_FinalURLHostNameResolvingToNonPublicIsRefused", "internal/research/fetch/backends/extension_test.go::TestLocalExtract_FinalURLLocalhostNameRefusedByDefault"], epoch: 2 }
  "f-63b314c37db7": { tests: ["internal/research/fetch/backends/extension_test.go::TestSearXNG_BrokenBodyIsNotReportedAsBadFormat"], epoch: 2 }
  "f-8da4152b1743": { tests: ["internal/research/fetch/backends/extension_test.go::TestCheck_BrokenBodyIsNotMisconfigured"], epoch: 2 }
  "f-b9e83c9eaae4": { tests: ["internal/research/fetch/backends/extension_test.go::TestSearXNG_429RetryAfterOverflowIsCapped"], epoch: 2 }
```

Guard-decision tests (no criterion of their own; they encode the coordinator decision of the plan and are not in the block):
`TestNewSearXNG_RejectsPublicLiteralIP`, `TestNewSearXNG_AcceptsLoopbackAndPrivate`, `TestNewSearXNG_AllowPublicLiftsRestriction`,
`TestNewSearXNG_RejectsBadScheme`, `TestNewSearXNG_RejectsEmptyAndUserinfo`, `TestSearXNG_RedirectIsNotFollowed` in `searxng_local_test.go`.

## Properties

- `self-hosted-extraction-backends#AC-1`: for any SearXNG JSON response and any Limit L >= 1, Search returns at most L items, each with an http(s) URL and provider `searxng` - `internal/research/fetch/backends/property_test.go::TestSearXNG_PropertyAtMostLimitHTTPURLsAndProvider`; generator: 0..14 results, a third with an unusable URL, L in 1..10, 40 runs, seed 20261016
- `self-hosted-extraction-backends#AC-1`: for any result list, Search keeps the order of the backend response (the first usable results, in order) - `internal/research/fetch/backends/property_test.go::TestSearXNG_PropertyKeepsBackendOrder`; generator: as above, L in 1..20, seed 20261017
- `self-hosted-extraction-backends#AC-4`: for any call, DefaultOrder equals the decision-report table and mutating a returned map does not change the next result - `internal/research/fetch/backends/property_test.go::TestDefaultOrder_PropertyEqualsReportAndIsolatedFromMutation`; generator: random mutation (append, overwrite, delete, insert) per run, 40 runs
- `self-hosted-extraction-backends#EC-1`: for any page whose FinalURL host is not a public address, Extract fails with `fetch.ErrPrivateAddress` and returns no text - `internal/research/fetch/backends/property_test.go::TestLocalExtract_PropertyNonPublicFinalURLIsRefused`; generator: random loopback, private, link-local IPv4 and `::1` / `fe80::` hosts, http or https, random port and path, 80 runs

## Manual Criteria

None.

## Extensions

- `f-89b4a6fe3125` (epoch 2): Final URL with a host name is not checked by the SSRF policy - `internal/research/fetch/backends/extension_test.go::TestLocalExtract_FinalURLHostNameResolvingToNonPublicIsRefused`, `internal/research/fetch/backends/extension_test.go::TestLocalExtract_FinalURLHostNameResolvingToPublicPasses`, `internal/research/fetch/backends/extension_test.go::TestLocalExtract_FinalURLLocalhostNameRefusedByDefault`
- `f-c050fdb3c01d` (epoch 2): LocalExtract address policy skips host names (duplicate of f-89b4a6fe3125) - `internal/research/fetch/backends/extension_test.go::TestLocalExtract_FinalURLHostNameResolvingToNonPublicIsRefused`, `internal/research/fetch/backends/extension_test.go::TestLocalExtract_FinalURLLocalhostNameRefusedByDefault`
- `f-63b314c37db7` (epoch 2): Truncated, oversized or timed-out body reported as missing JSON format - `internal/research/fetch/backends/extension_test.go::TestSearXNG_BrokenBodyIsNotReportedAsBadFormat`
- `f-8da4152b1743` (epoch 2): Oversized or interrupted body is reported as missing JSON format - `internal/research/fetch/backends/extension_test.go::TestCheck_BrokenBodyIsNotMisconfigured`
- `f-b9e83c9eaae4` (epoch 2): Retry-After seconds overflow time.Duration - `internal/research/fetch/backends/extension_test.go::TestSearXNG_429RetryAfterOverflowIsCapped`
- `f-6a88a9364233` (epoch 2): Extract doc comment claims host names are resolved and checked - covered by the tests of `f-89b4a6fe3125`; no separate test (documentation fix).
