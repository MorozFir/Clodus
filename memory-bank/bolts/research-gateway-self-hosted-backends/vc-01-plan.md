---
stage: plan
bolt: research-gateway-self-hosted-backends
created: 2026-10-15T09:00:00Z
---

# Plan - research-gateway

## Objective

Deliver the SearXNG provider and local page extraction selected by the approved decision report
(`research/search-tool-decision.md` sections 4, 5, 9) as the new package `internal/research/fetch/backends`
(story `self-hosted-extraction-backends`). Crawl4AI and Firecrawl are not implemented. Backends sit behind the existing
`provider.Provider` port; guard and rate-limit decorators of parallel bolts are not touched.

## Criteria

### self-hosted-extraction-backends

- `self-hosted-extraction-backends#AC-1`: **Given** a configured SearXNG base URL with JSON output enabled, **When** web, docs or papers search routes to `searxng`, **Then** results carry URL, title, snippet and provider id; recorded-response contract tests cover success, empty result and HTTP errors
- `self-hosted-extraction-backends#AC-2`: **Given** SearXNG returns HTTP 429 or is unreachable, **When** called, **Then** the router fallback rules apply and the failure reason is recorded
- `self-hosted-extraction-backends#AC-3`: **Given** `clodus setup --check` or a health probe, **When** SearXNG lacks the JSON format, **Then** the provider is reported as misconfigured with an actionable message
- `self-hosted-extraction-backends#AC-4`: **Given** default config, **When** generated, **Then** the per-class order equals the decision report (web: searxng; docs: deepwiki, context7, searxng; code: deepwiki, github-search; papers: arxiv, searxng) and page extraction is local
- `self-hosted-extraction-backends#EC-1`: backend returns content for a different final URL -> final URL is taken from the backend response and checked by the SSRF policy

Plan-defined interpretations (to be confirmed at CP-A):

- The class key of papers is `paper` (`provider.ClassPaper`, the key accepted by `provider.NewStaticRegistry`); `papers` in AC-4 is the report's name of the same class.
- "Default config, when generated" is realised as data owned by this bolt: `backends.DefaultOrder()` and `backends.DefaultExtraction`. Writing them into `.clodus/config.yaml` belongs to `research-installer-setup`.
- "Health probe" is `(*SearXNG).Check(ctx) Health`; `clodus setup --check` (installer bolt) consumes it.
- Self-hosted guard decision (coordinator): the SearXNG base URL is accepted by default only when it is a loopback or private-network address (literal IP checked at construction, resolved address checked at dial time); `SearXNGSettings.AllowPublic` lifts the restriction explicitly. Redirects from the backend are not followed.

## Scope

Profile: `go` (bolt frontmatter).

- `production_globs`: owned `internal/research/fetch/backends/**/*.go` (profile defaults cover it).
- `test_globs`: profile defaults; owned `internal/research/fetch/backends/*_test.go` and `internal/research/fetch/backends/testdata/**` (recorded SearXNG responses: success, empty, HTML instead of JSON).
- `stub_files` (declared in `bolt.md`): `errors.go`, `searxng.go`, `local_extract.go`, `defaults.go` in `internal/research/fetch/backends/`; stubs return zero values or `ErrNotImplemented`.
- Public interfaces introduced (package `backends`):
  - `SearXNGSettings{BaseURL string; AllowPublic bool; TimeoutSeconds int}`; `NewSearXNG(SearXNGSettings, ...SearXNGOption) (*SearXNG, error)`; `*SearXNG` implements `provider.Provider` (id `searxng`, classes web, docs, paper, free, no credential); `(*SearXNG).Check(ctx) Health`; `Health{Status, Message}` with statuses `ok`, `misconfigured`, `unreachable`, `error`.
  - `Extractor` interface and `LocalExtract` (`NewLocalExtract(PageFetcher, ...ExtractOption)`, `Extract(ctx, rawURL) (fetch.Page, error)`) over `fetch.Fetcher`; id constant `LocalExtractID = "local-extract"`.
  - `DefaultOrder() map[string][]string`, `DefaultExtraction`.
  - Sentinels: `ErrNotImplemented` (stub), `ErrNotLocal`, `ErrMisconfigured`, `ErrBadResponse`.
- Existing interfaces consumed read-only: `provider.Provider`, `provider.RateLimitError`, `fetch.Fetcher`, `fetch.Page` (`Truncated`, `FinalURL`), `fetch.Policy`, `fetch.PublicOnly`, `router.Router`, `provider.NewStaticRegistry`.
- Wiring outside owned paths (needs the decision at CP-A): `internal/research/config/config.go` (a `searxng` settings field; the loader rejects unknown keys) and `internal/research/module.go` (include the backends module). Plan default: not touched; the package exports `backends.Module` (fx) that provides `*SearXNG` into `provider.ProvidersGroup` from a `backends.SearXNGSettings` value, and the wiring is left to the coordinator at integration or to `research-installer-setup`.

## Planned Traceability

Test ids are `<file>::<full test name>`; the test author finalizes names in `vc-02-test-plan.md`. Paths relative to
`internal/research/fetch/backends/`. Tests use `httptest` fakes on loopback; no live SearXNG.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `#AC-1` | `searxng_test.go` :: `TestSearXNG_SuccessMapsURLTitleSnippetProvider`, `TestSearXNG_EmptyResultIsEmptyResponse`, `TestSearXNG_HTTPErrorsAreErrors` (500, 503, 404), `TestSearXNG_RequestShape` (path `/search`, `format=json`, query escaped, category per class: web and docs `general`, paper `science`), `TestSearXNG_LimitCapsItems`, `TestSearXNG_DropsResultsWithoutHTTPURL`, `TestSearXNG_Descriptor` (id, classes web/docs/paper, free, no credential), `TestSearXNG_MalformedJSONIsBadResponse`, `TestSearXNG_OversizedBodyIsBounded` | recorded responses in `testdata/` |
| `#AC-2` | `searxng_route_test.go` :: `TestRoute_SearXNG429FallsBackAndRecordsRateLimited`, `TestRoute_SearXNGUnreachableFallsBackAndRecordsError`, `TestRoute_SearXNGRetryAfterHonoured`, `TestRoute_SearXNGEmptyRecordsEmpty`; `searxng_test.go` :: `TestSearXNG_429ReturnsRateLimitErrorWithRetryAfter` | real `router.Router` + `provider.NewStaticRegistry`; failure list asserted |
| `#AC-3` | `health_test.go` :: `TestCheck_OKWhenJSONEnabled`, `TestCheck_MisconfiguredWhenJSONForbidden` (HTTP 403), `TestCheck_MisconfiguredWhenHTMLInsteadOfJSON`, `TestCheck_UnreachableWhenConnectionRefused`, `TestCheck_MessageIsActionable` (names `search.formats` and `json`, no base URL credentials) | message text asserted for the keywords |
| `#AC-4` | `defaults_test.go` :: `TestDefaultOrder_EqualsDecisionReport` (exact map), `TestDefaultOrder_ReturnsCopy`, `TestDefaultOrder_ClassKeysAreValidClasses`, `TestDefaultExtraction_IsLocal` | map compared with the report table literal |
| `#EC-1` | `local_extract_test.go` :: `TestLocalExtract_FinalURLFromBackendIsCheckedByPolicy` (fake fetcher returns a private/loopback `FinalURL` -> `fetch.ErrPrivateAddress`), `TestLocalExtract_NonHTTPFinalURLRejected`, `TestLocalExtract_AllowedFinalURLPassesAndKeepsFetchFields` | policy defaults to `fetch.PublicOnly` |
| (extraction) | `local_extract_test.go` :: `TestLocalExtract_ReturnsTextAndTruncatedFromFetcher`, `TestLocalExtract_FetchErrorPropagates`, `TestLocalExtract_RealFetcherExtractsHTML` (httptest + `fetch.New` with a loopback-allowing policy and `WithPolicy` on the extractor) | reuses charset and `Truncated` of `internal/research/fetch` |
| (guard decision) | `searxng_local_test.go` :: `TestNewSearXNG_RejectsPublicLiteralIP`, `TestNewSearXNG_AcceptsLoopbackAndPrivate` (127.0.0.1, ::1, localhost, 10.x, 192.168.x, 172.16.x), `TestNewSearXNG_AllowPublicLiftsRestriction`, `TestNewSearXNG_RejectsBadScheme`, `TestNewSearXNG_RejectsEmptyAndUserinfo`, `TestSearXNG_RedirectIsNotFollowed` | redirect to a public address returns an error |

Manual criteria: none.

## Properties

- `#AC-1`: For any SearXNG JSON response and any `Limit` L >= 1, `Search` SHALL return at most L items, each with an `http` or `https` URL and `Provider` equal to `searxng`.
- `#AC-1`: For any result list, `Search` SHALL keep the order of the backend response.
- `#AC-4`: For any call, `DefaultOrder` SHALL return a map equal to the decision-report table and mutating the returned map SHALL NOT change the next result.
- `#EC-1`: For any page returned by the fetcher whose `FinalURL` host is not a public address, `Extract` SHALL fail with `fetch.ErrPrivateAddress`.

## Security Surface

- Entry points: SearXNG base URL from configuration (operator input), query text from the router, JSON body from the backend (untrusted), URLs and snippets inside it, `Retry-After` header, `FinalURL` returned by a fetcher.
- Trust boundaries: operator config -> HTTP client (SSRF: base URL restricted to loopback/private unless `AllowPublic`; dial-time address check; no redirects; no proxy variables); backend JSON -> `provider.Item` (scheme filter, bounded body size, bounded item count); fetched page -> text (existing fetch policy plus the final-URL check).
- Sinks: outbound HTTP GET carrying the query text (query guard is a decorator of a parallel bolt and runs before the provider), error messages (must not carry base URL credentials or response bodies), items returned to the client.

## Loop Budget

- `max_rounds`: 3 (project default, kept)
- `max_extra_rounds`: 1 (project default, kept)
- Justification: two small components (one HTTP provider, one extractor wrapper over an existing fetcher) and one data function; 5 criteria; the security surface is a single outbound client with a restricted base URL. Comparable bolts (`research-gateway-fetch-charset`) completed within the defaults.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `go` | bolt frontmatter |
| `stub_files` | four files of `internal/research/fetch/backends/` | declared in `bolt.md` before `aidlc-gate init` |
| `thresholds.changed_line_coverage` | 0.8 (default) | error branches get their own tests |

Tooling: `go test -p 2` for the local runs; no container is started (tests use `httptest`).

## Prior Decisions

`decision-index.md` does not exist. Constraints: `coding-standards.md` (bilingual comments, strict lint, `wrapcheck`, `bodyclose`), decision report `search-tool-decision.md` (approved: SearXNG plus local extraction; Crawl4AI and Firecrawl not in the first release), guard decision (self-hosted backends only on loopback or private network by default), scope of 2026-10-10 (free search only, Semantic Scholar excluded).
