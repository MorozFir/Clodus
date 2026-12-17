---
stage: plan
bolt: research-gateway-keyless-providers
created: 2026-10-15T20:40:00Z
---

# Plan - research-gateway

## Objective

Implement the free provider adapters selected by the approved decision report (`search-tool-decision.md` section 9) behind the
existing `provider.Provider` port: `arxiv`, `deepwiki`, `context7`, `github-search`, plus the default per-class order
(`defaults.yaml`). Story: `keyless-baseline-providers`. SearXNG and local extraction belong to
`research-gateway-self-hosted-backends`; the guard and rate-limit decorators belong to parallel bolts and are not used here.
Carry-over criteria added by the coordinator: `#AC-4` (f-16a98f9597e3) and `#AC-5` (f-90beec38dd90).

## Criteria

### keyless-baseline-providers

- `keyless-baseline-providers#AC-1`: **Given** the decision report, **When** this bolt completes, **Then** every free provider listed there has an adapter with recorded-response contract tests; every adapter honours context cancellation and provider errors are logged without query content (carry-over f-16a98f9597e3, f-90beec38dd90)
- `keyless-baseline-providers#AC-2`: **Given** no credentials and SearXNG configured, **When** each research tool is called, **Then** results come from keyless and self-hosted providers; keyed free providers (Context7, GitHub token) are used only when their key resolves
- `keyless-baseline-providers#AC-3`: **Given** default config, **When** generated, **Then** per-class order equals the decision report
- `keyless-baseline-providers#AC-4` (plan-defined from the carry-over of AC-1, f-16a98f9597e3): **Given** a call whose context is cancelled or whose deadline passes while the provider is waiting for the network, **When** `Search` runs on any of the four adapters, **Then** it returns promptly with an error satisfying `errors.Is(err, context.Canceled)` / `errors.Is(err, context.DeadlineExceeded)` and leaves no goroutine or open connection behind (contract test per adapter against a hanging `httptest` server)
- `keyless-baseline-providers#AC-5` (plan-defined from the carry-over of AC-1, f-90beec38dd90): **Given** a failing provider call, **When** the adapter logs the failure or returns the error, **Then** neither the log record nor the error text contains the query text, the library/repository value or a URL carrying them (provider id, class, HTTP status and error kind only)
- `keyless-baseline-providers#EC-1`: optional GitHub token present -> used for higher rate limits (Authorization header sent, code search enabled); still keyless when absent (repository search only, no header)

Interpretation notes (stated for CP-A, no scope change):

- `#AC-2` "each research tool is called" is verified at adapter and registry level: with `NewStaticRegistry` over the four adapters and a resolver that has no secrets, `Enabled(class)` returns the keyless ones (`arxiv`, `deepwiki`, `github-search`) and omits `context7` (`no-credential`); with the Context7 key it appears. The end-to-end tool call with SearXNG is covered by `research-gateway-self-hosted-backends` and `cross-client-e2e`.
- Query field mapping: `provider.Query.Library` carries the repository identifier (`owner/repo`) for `deepwiki` and the library name for `context7`. `deepwiki` with an empty `Library` is skipped: no network call, empty `Response` with a note.
- Class names follow `provider.Class`: `web`, `docs`, `code`, `paper` (the report's "papers" is `paper`).

## Design decisions

1. Package `internal/research/providers/free` (one package, one file per adapter, shared HTTP/MCP helpers in `free.go`, `module.go` with `fx.Module` and `provider.AsProvider` per adapter). Constructors take options (`WithBaseURL`, `WithHTTPClient`, `WithLogger`, `WithSleep`), so tests point adapters at `httptest` servers.
2. `arxiv`: `GET {base}/api/query` (Atom XML), class `paper`, no credential, cost free. XML decoded with `encoding/xml`, body capped (`io.LimitReader`).
3. `deepwiki`: MCP client (`github.com/modelcontextprotocol/go-sdk` v1.8.0, already in `go.mod`) over streamable HTTP to `https://mcp.deepwiki.com/mcp`, tool `ask_question` (`repoName`, `question`), classes `docs` and `code`. Tests use an in-process MCP server from the same SDK behind `httptest`.
4. `context7`: MCP client to `https://mcp.context7.com/mcp`, tools `resolve-library-id` then `query-docs`, class `docs`, `RequiresCredential: true`, credential reference `context7-api-key` (env `CLODUS_CONTEXT7_API_KEY` through the existing resolver), `Authorization: Bearer`. "No documentation matched" and an unresolvable library produce an empty `Response`, not an error (decision report section 9).
5. `github-search`: `GET {base}/search/repositories` always; `GET {base}/search/code` only when a token resolves (GitHub rejects unauthenticated code search). Class `code`, `RequiresCredential: false`; the token (`github-token`, env `CLODUS_GITHUB_TOKEN`) is read through the credential resolver at call time and a missing token is not an error. HTTP 502/503/504 are retried once after a context-aware wait (decision: the adapter retries, the router retries only rate limits); 429 and 403 with `x-ratelimit-remaining: 0` return `*provider.RateLimitError` with the `Retry-After`/reset delay. Per-minute pacing (30 per minute) is the rate-limit decorator's job and is not duplicated here.
6. Error hygiene: every transport error is unwrapped from `*url.Error` and wrapped with provider id and status only; logging goes through an injected `*slog.Logger` with attributes `provider`, `class`, `status`, `kind` and never the query, library or URL.
7. `defaults.yaml` (package `config`, embedded by `embed.go` as `DefaultsYAML`): `providers: [arxiv, deepwiki, context7, github-search, searxng]`, `order: {web: [searxng], docs: [deepwiki, context7, searxng], code: [deepwiki, github-search], paper: [arxiv, searxng]}`. `searxng` is listed ahead of its adapter (the registry ignores ids that have no adapter; `Enabled` skips them).

## Scope

Profile: `go` (bolt frontmatter).

- `production_globs`: profile defaults plus `internal/research/config/defaults.yaml` (bolt override, recorded in `bolt.md`); owned: `internal/research/providers/free/*.go`.
- `test_globs`: profile defaults; owned fixtures: `internal/research/providers/free/testdata/**` (recorded responses taken from `bench/search/testdata/fixtures/{arxiv,deepwiki,context7,github-search}` and trimmed).
- `stub_files`: `internal/research/providers/free/{free,arxiv,deepwiki,context7,githubsearch}.go`, `internal/research/config/defaults.yaml`, `internal/research/config/embed.go` (declared in `bolt.md` before `aidlc-gate init`).
- Public interfaces touched: package `free` (`NewArxiv`, `NewDeepWiki`, `NewContext7`, `NewGitHubSearch`, options, `Module`), `config.DefaultsYAML`, `defaults.yaml` content.
- **Owned-path extension requested at CP-A**: (a) `internal/research/config/embed.go` (new file in `config/`, only `//go:embed defaults.yaml` and the exported `DefaultsYAML`; `go:embed` cannot reach `defaults.yaml` from another package) plus its test `internal/research/config/defaults_test.go`; (b) `internal/research/module.go` (one line: add `free.Module` to `research.Module`; without it the adapters are never registered at start). No other file outside the owned paths is touched; `go.mod` needs no change. If (b) is refused, wiring is left to `research-installer-setup`.

## Planned Traceability

Paths relative to `internal/research/providers/free/` unless noted. The test author finalizes names in `vc-02-test-plan.md`.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `#AC-1` | `arxiv_test.go` :: `TestArxiv_ParsesRecordedFeed`, `TestArxiv_EmptyFeedIsEmptyResponse`, `TestArxiv_HTTPErrorIsError`, `TestArxiv_MalformedXMLIsError`; `deepwiki_test.go` :: `TestDeepWiki_AnswersRecordedQuestion`, `TestDeepWiki_NoRepositorySkipsWithoutCall`, `TestDeepWiki_ToolErrorIsError`; `context7_test.go` :: `TestContext7_ResolvesAndQueriesRecordedDocs`, `TestContext7_NoDocumentationMatchedIsEmpty`, `TestContext7_UnresolvedLibraryIsEmpty`; `githubsearch_test.go` :: `TestGitHub_RepositoriesRecorded`, `TestGitHub_CodeSearchRecorded`, `TestGitHub_503RetriedOnce`, `TestGitHub_RateLimitedMapsToRateLimitError`; `contract_test.go` :: `TestContract_DescriptorsMatchDecisionReport`, `TestContract_ItemsHaveURLTitleProvider` | recorded fixtures, no network; descriptors: ids, classes, `RequiresCredential`, cost `free` |
| `#AC-2` | `registry_test.go` :: `TestRegistry_NoCredentialsEnablesKeylessOnly`, `TestRegistry_Context7EnabledWithKey`, `TestRegistry_GitHubStillEnabledWithoutToken` | real `provider.NewStaticRegistry` with a map-backed resolver |
| `#AC-3` | `internal/research/config/defaults_test.go` :: `TestDefaults_OrderEqualsDecisionReport`, `TestDefaults_ProvidersListed`, `TestDefaults_DecodesIntoSettings` | strict YAML decode (unknown keys rejected) |
| `#AC-4` | `contract_test.go` :: `TestContract_CancelledContextReturnsPromptly` (table: 4 adapters), `TestContract_DeadlineExceededReturnsPromptly` (table), `TestContract_NoGoroutineLeakAfterCancel` | hanging `httptest` server; assert `errors.Is`, elapsed under a bound, goroutine count back to baseline |
| `#AC-5` | `contract_test.go` :: `TestContract_LogsNeverContainQuery` (table), `TestContract_ErrorsNeverContainQuery` (table), `TestContract_LogsNeverContainRepositoryOrLibrary` | unique marker in query/library; failing server (500, reset connection, malformed body); capture handler on the injected logger |
| `#EC-1` | `githubsearch_test.go` :: `TestGitHub_TokenSendsAuthorizationAndEnablesCodeSearch`, `TestGitHub_NoTokenRepositoriesOnlyNoHeader` | request recorded by the fake server |

Manual criteria: none.

## Properties

- `#AC-5`: For any query text, library and failure kind (HTTP status, connection reset, malformed body, tool error), every log record and returned error of every adapter SHALL NOT contain the query text, the library value or a URL built from them.
- `#AC-4`: For any adapter and any cancellation point (before the call, while waiting for headers, while reading the body), `Search` SHALL return within a fixed bound after cancellation with an error that wraps the context error.
- `#AC-1`: For any recorded response, an adapter SHALL return only items with a non-empty URL and Provider equal to its descriptor id, and at most `Query.Limit` items when the limit is positive.

## Security Surface

- Entry points: the model-composed `provider.Query` (text, library) and the credentials (`context7-api-key`, `github-token`).
- Trust boundaries: query text -> outbound HTTP/MCP request to third-party APIs (the query leaves the machine; outbound guards are separate bolts); third-party responses (XML, JSON, MCP text) -> adapters -> items shown to the research client (untrusted content).
- Sinks: outbound requests (URL encoding of the query; `Authorization` headers go only to the configured hosts and are never logged), `slog` records (no query, no credentials), returned errors, response body size, XML decoding (arXiv), redirect handling of the HTTP client (credentials not forwarded to other hosts).
- Not applicable: filesystem writes, shell execution, SQL.

## Loop budget

- `max_rounds`: 3 (project default kept).
- `max_extra_rounds`: 1 (project default kept).
- Justification: four independent adapters of roughly 150-300 lines each, one story, five verbatim or plan-defined criteria; every adapter parses untrusted third-party responses and handles credentials, so a security round and two fix rounds are expected to be enough. The previous bolts of this unit (`research-gateway-routing`, `research-gateway-fetch-charset`) ended within three rounds plus at most one extra round. On exhaustion the loop escalates and the coordinator may raise the limits with `aidlc-gate budget`.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `go` | bolt frontmatter |
| `production_globs` | profile defaults + `internal/research/config/defaults.yaml` | the default order is a production artifact (`#AC-3`) and must be writable in `implementing` |
| `stub_files` | seven files listed in Scope | declared in `bolt.md` before `aidlc-gate init` |
| `thresholds.changed_line_coverage` | 0.8 (default) | error branches get their own tests |

## Prior Decisions

`decision-index.md` does not exist. Constraints: `coding-standards.md` (bilingual comments, strict lint: `wrapcheck`, `bodyclose`, `errorlint`, `gosec`), approved `search-tool-decision.md` (adapter set, order table, 503 retryable, "no documentation matched" is empty, Semantic Scholar/OpenAlex/Crossref excluded), requirements clarifications 12-15 (free only, self-hosted first). Parallel bolts (guard, rate-limits, self-hosted-backends) do not depend on this one and this bolt does not depend on them: adapters are plain `provider.Provider` values. Memory: `go test -p 2`, no Docker services.
