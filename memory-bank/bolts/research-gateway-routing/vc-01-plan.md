---
stage: plan
bolt: research-gateway-routing
created: 2026-10-09T21:20:00Z
---

# Plan - research-gateway

## Objective

Deliver the `research` module of `clodus` up to routing: the provider port with an fx registry, per-class routing
with fallback and decorators, the MCP tools and CLI commands `research_web_search`, `research_docs_search`,
`research_code_search`, `research_paper_search`, `research_fetch`, and page fetch with a per-session fetch log in
`state.db`. Covers stories `provider-port-and-registry`, `class-routing-and-fallback`, `research-tools-mcp-and-cli`
and `page-fetch-and-fetch-log`. No concrete search provider is delivered here (keyless and paid adapters are separate
bolts); the module is exercised with test providers registered in tests only. Carry-over items of
`clodus-skeleton-foundation` are planned as section `mcp-hardening`.

## Criteria

### provider-port-and-registry

- `provider-port-and-registry#AC-1`: **Given** an adapter implementing the port and registered via fx, **When** clodus starts, **Then** the registry lists it with its id, supported classes, `requires_credential` flag and cost model
- `provider-port-and-registry#AC-2`: **Given** a test adapter registered only in a test, **When** routed, **Then** it serves calls without code changes outside its package
- `provider-port-and-registry#AC-3`: **Given** a keyed provider whose credential does not resolve, **When** the registry builds the enabled set, **Then** the provider is disabled with reason `no-credential`
- `provider-port-and-registry#AC-4`: **Given** a provider not listed in config `research.providers`, **When** the enabled set is built, **Then** it is disabled with reason `not-selected`
- Edge cases: `none`

### class-routing-and-fallback

- `class-routing-and-fallback#AC-1`: **Given** order [a, b] for class web and both enabled, **When** a succeeds, **Then** the result names `a` as served_by and lists no failures
- `class-routing-and-fallback#AC-2`: **Given** a fails with error, timeout, HTTP 429 after one retry, quota exhaustion or empty result, **When** called, **Then** b serves and the result lists a with the reason
- `class-routing-and-fallback#AC-3`: **Given** all providers fail, **When** called, **Then** the tool returns `isError: true` listing each provider and reason
- `class-routing-and-fallback#AC-4`: **Given** a decorator registered for the router (guard, budget), **When** a call is routed, **Then** decorators run in registration order before each provider attempt
- `class-routing-and-fallback#EC-1`: provider exceeds timeout -> attempt cancelled via context; next provider tried

### research-tools-mcp-and-cli

- `research-tools-mcp-and-cli#AC-1`: **Given** `clodus serve --mcp`, **When** `tools/list` runs, **Then** `research_web_search`, `research_docs_search`, `research_code_search`, `research_paper_search` and `research_fetch` are listed with strict input and output schemas
- `research-tools-mcp-and-cli#AC-2`: **Given** a search call, **When** it succeeds, **Then** each item has URL, title, snippet, provider id and retrieval timestamp, and the result has served_by, failures and estimated cost
- `research-tools-mcp-and-cli#AC-3`: **Given** `clodus research web-search --json <query>`, **When** run, **Then** the output equals the MCP tool result for the same input
- `research-tools-mcp-and-cli#AC-4`: **Given** the docs tool, **When** called with library and version, **Then** they are passed to providers that support versions and ignored by others with a note
- `research-tools-mcp-and-cli#EC-1`: client closes stdin while a research call is in flight (the MCP SDK cancels the handler context) -> the provider attempt or network fetch is cancelled; the audit entry (status `cancelled`) is still written; a fetch whose body was fully read before the cancellation still stores its fetch log row; no result is delivered
- `research-tools-mcp-and-cli#EC-2`: all providers failed -> the result is an error listing each provider and its reason, without internal paths or stack traces

### page-fetch-and-fetch-log

- `page-fetch-and-fetch-log#AC-1`: **Given** an HTML URL, **When** `research_fetch` runs, **Then** it returns main-content text, title, final URL after redirects, content hash and truncation flag
- `page-fetch-and-fetch-log#AC-2`: **Given** a fetch, **When** it completes, **Then** the session fetch log in `state.db` stores session id, URL, final URL, timestamp and normalized text
- `page-fetch-and-fetch-log#AC-3`: **Given** a URL with a non-http(s) scheme or a private network address, **When** fetched, **Then** the call is rejected
- `page-fetch-and-fetch-log#AC-4`: **Given** a PDF URL, **When** fetched, **Then** text is extracted or the result states `unsupported-content` with the content type
- `page-fetch-and-fetch-log#EC-1`: response over size limit -> truncated at the limit, flag set

### mcp-hardening (carried over from clodus-skeleton-foundation; plan-defined criteria)

These criteria are not in a story file. They exist because `class-routing-and-fallback#AC-3` cannot be met through
the current `internal/mcp` (every handler error is masked), and because the carried-over findings live in the same
function. Each is traced to a finding or a story criterion.

- `mcp-hardening#AC-1` (needed by `class-routing-and-fallback#AC-3`): **Given** a handler that returns `*mcp.ToolError`, **When** it is called, **Then** the result has `isError: true` and its text is exactly the error's message, and the error is not logged at error level; **Given** any other handler error or panic, **Then** the result stays the generic internal error text (no cause, no path, no stack trace)
- `mcp-hardening#AC-2` (finding `f-c71c12af1fe6`): **Given** a handler result that cannot be encoded as JSON, **When** the call finishes, **Then** the server log receives an error entry with the tool name and the encoding error before the generic error result is returned
- `mcp-hardening#AC-3` (finding `f-d57d919614d0`): **Given** arguments that contain a duplicate object key or two keys that differ only by letter case, **When** the call is handled, **Then** the result is `isError: true` with a validation message and the handler is not called; **Given** valid arguments, **Then** the handler receives the same value that was validated (canonical re-encoding of the validated document)
- Open follow-up, not implemented here: `f-2c9faa38a0cf` (`app.Run` builds the fx graph twice); `Run` is not touched by this bolt, so it stays an accepted finding of the previous bolt and is listed in the CP-C report.

## Scope

Profile: `go` (bolt frontmatter override).

- `production_globs`: `cmd/**/*.go`, `internal/**/*.go`, `pkg/**/*.go` (profile defaults); plus the non-Go owned
  files written by the implementer: `internal/research/fetch/migrations/*.sql`.
- `test_globs`: `**/*_test.go`, `**/testdata/**`, `**/testutil/**`, `**/testhelpers/**` (profile defaults).
  Fixtures: `internal/research/fetch/testdata/*.html`, `*.pdf`; provider test doubles in `internal/research/testutil`.
- `stub_files` (declared in `bolt.md` before `aidlc-gate init`; bodies return zero values or `ErrNotImplemented`):
  - `go.mod`, `go.sum` (dependency pins, see Prior Decisions)
  - `internal/research/module.go`
  - `internal/research/config/config.go`
  - `internal/research/provider/{provider,errors,registry}.go`
  - `internal/research/router/{router,decorator}.go`
  - `internal/research/fetch/{fetch,policy,extract,log}.go`
  - `internal/research/tools/{service,tools,commands}.go`
  - `internal/mcp/tool_error.go`
- Not stubs (existing behaviour changes, the tests fail by assertion): `internal/mcp/server.go`,
  `internal/app/app.go` (module registration line).
- Owned-path extensions approved at the planning checkpoint (2026-10-09): `internal/mcp/**` (ToolError,
  `f-c71c12af1fe6`, `f-d57d919614d0`), `internal/app/app.go` (one registration line), `go.mod`, `go.sum`
  (dependencies). Reasons are recorded next to each path in `bolt.md`.

### Public interfaces (names are the contract the test author starts from; the stubs fix the final signatures)

`internal/research/config` (package `config`, imported as `rconfig`):

- `Settings{Providers []string "providers"; Order map[provider.Class][]string "order"; TimeoutSeconds int "timeout_seconds"; Fetch FetchSettings "fetch"}`
  with `FetchSettings{MaxBytes int "max_bytes"; TimeoutSeconds int "timeout_seconds"; MaxRedirects int "max_redirects"}`.
  Defaults: no providers, 20 s provider timeout, 2 MiB fetch limit, 15 s fetch timeout, 5 redirects.
  `Load(c *config.Config) (Settings, error)` decodes the section `research` through `config.Section` (unknown keys
  rejected with the key path). Section name constant `SectionName = "research"`.

`internal/research/provider`:

- `Class` string with `ClassWeb`, `ClassDocs`, `ClassCode`, `ClassPaper` (`"web"`, `"docs"`, `"code"`, `"paper"`).
- `CostModel{Kind string; PerCallUSD float64}`; kinds `CostFree = "free"`, `CostPerCall = "per-call"`.
- `Descriptor{ID string; Classes []Class; RequiresCredential bool; Credential string; Cost CostModel; SupportsVersions bool}`;
  `Credential` is the secret reference name resolved through the secrets resolver.
- `Query{Class Class; Text string; Limit int; Library string; Version string}`;
  `Item{URL, Title, Snippet, Provider string; RetrievedAt time.Time}`; `Response{Items []Item; Notes []string}`.
- `Provider` interface: `Descriptor() Descriptor`; `Search(ctx context.Context, q Query) (Response, error)`.
- Sentinels and types in `errors.go`: `ErrRateLimited` (adapter returns it for HTTP 429; may be wrapped by
  `RateLimitError{RetryAfter time.Duration}` that satisfies `errors.Is(err, ErrRateLimited)`), `ErrQuotaExhausted`.
- `Entry{Descriptor Descriptor; Enabled bool; Reason string}`; reason constants `ReasonNoCredential = "no-credential"`,
  `ReasonNotSelected = "not-selected"`.
- `CredentialResolver` interface (declared here, satisfied by `*secrets.Resolver`): `Resolve(ctx, name string) (string, error)`.
- `ProvidersGroup = "clodus.research.providers"`, `AsProvider(ctor any) fx.Option`.
- `Registry`: `NewRegistry(p RegistryParams) (*Registry, error)` (`RegistryParams` is an `fx.In` with the provider group,
  `Settings` and `CredentialResolver`); `NewStaticRegistry(ctx, providers []Provider, settings Settings, r CredentialResolver) (*Registry, error)`
  for tests; `(*Registry).List() []Entry` (sorted by id); `(*Registry).Enabled(class Class) []Provider` (config `order[class]`
  when present, otherwise the order of `research.providers`, only enabled providers that support the class).
  Duplicate provider ids fail construction. A provider listed in `research.providers` but not registered is ignored.
  `Module = fx.Module("research-provider", fx.Provide(NewRegistry))`.

`internal/research/router`:

- `Attempt{Provider provider.Descriptor; Query provider.Query}`;
  `Decorator func(ctx context.Context, a Attempt) error` (error rejects that attempt: recorded as a failure with reason
  `rejected` and the next provider is tried); `DecoratorsGroup = "clodus.research.decorators"`, `AsDecorator(ctor any) fx.Option`.
- `Failure{Provider string; Reason string}` with reason constants `ReasonError = "error"`, `ReasonTimeout = "timeout"`,
  `ReasonRateLimited = "rate-limited"`, `ReasonQuotaExhausted = "quota-exhausted"`, `ReasonEmpty = "empty"`,
  `ReasonRejected = "rejected"`.
- `Result{Items []provider.Item; ServedBy string; Failures []Failure; Notes []string; Cost Cost}`,
  `Cost{Amount float64; Currency string}` (estimated cost of the serving provider's `PerCallUSD`, 0 for free).
- `AllFailedError{Failures []Failure}` (`Error()` lists provider and reason; `errors.Is(err, ErrAllFailed)`); `ErrAllFailed`;
  `ErrNoProvider` when no enabled provider supports the class (the message names the class).
- `Router`: `New(reg *provider.Registry, settings rconfig.Settings, opts ...Option) *Router`;
  `Options`: `WithDecorators(...Decorator)`, `WithSleep(func(ctx, time.Duration) error)`, `WithClock(func() time.Time)`;
  `NewFromParams(p Params)` for fx (`Params` collects `DecoratorsGroup`). `(*Router).Route(ctx, q provider.Query) (Result, error)`.
  Behaviour: providers tried in `Enabled(q.Class)` order; each attempt gets its own `context.WithTimeout(settings.TimeoutSeconds)`;
  a provider error classified `timeout` (attempt context deadline exceeded), `rate-limited` (one retry after
  `RetryAfter`, capped at 5 s, then fail), `quota-exhausted`, `empty` (zero items), otherwise `error`; cancellation of the
  parent context aborts the call with `ctx.Err()` and no further attempts; docs version note: when `q.Version != ""` and the
  serving provider has `SupportsVersions == false`, `Notes` gets `version-ignored:<provider id>` and the query passed to that
  provider has `Version` cleared. Every item has `RetrievedAt` set by the router clock when the provider left it zero, and
  `Provider` set to the serving provider id.
  `Module = fx.Module("research-router", fx.Provide(NewFromParams))`.

`internal/research/fetch`:

- `Policy` interface: `Allow(addr netip.AddrPort) bool`; `PublicOnly` (default) rejects loopback, private (RFC 1918,
  ULA fc00::/7), link-local, unspecified, multicast, CGNAT 100.64.0.0/10, benchmark 198.18.0.0/15, documentation ranges,
  cloud metadata 169.254.169.254, IPv4-mapped forms of all of these, and zone-scoped addresses.
- `Fetcher`: `New(settings rconfig.FetchSettings, opts ...Option) *Fetcher`; options `WithPolicy(Policy)`, `WithClock`,
  `WithTransport(http.RoundTripper)` (tests only; default transport dials through the policy at connection time, ignores
  proxy environment variables, and re-checks every redirect hop: scheme http/https only, hop limit, the policy applies to
  the dialled address of each hop).
  `(*Fetcher).Fetch(ctx, rawURL string) (Page, error)`;
  `Page{URL, FinalURL, Title, Text, ContentHash, ContentType, Status string; Truncated bool; FetchedAt time.Time; Complete bool}`;
  `Status` is `ok` or `unsupported-content`; `ContentHash` is the hex SHA-256 of the normalized text.
  Errors: `ErrScheme`, `ErrPrivateAddress`, `ErrTooManyRedirects`, `ErrHTTPStatus` (wraps the status code).
  `Extract(body []byte, contentType, pageURL string) (title, text string, err error)`: `text/html` and
  `application/xhtml+xml` through go-readability (main content, whitespace normalized), `text/plain` as is, anything
  else (including `application/pdf`) is `ErrUnsupportedContent` carrying the content type.
  Size limit: at most `MaxBytes` of the decoded body are read; if more exists, `Truncated` is set and the text is cut
  on a UTF-8 boundary. Compressed responses count decoded bytes.
- `Log` (fetch log): `NewLog(db *sql.DB) *Log`; `Record(ctx, Entry) error`; `Entries(ctx, sessionID string) ([]Entry, error)`;
  `Entry{SessionID, URL, FinalURL, ContentHash, Status string; FetchedAt time.Time; Text string}`; migration set
  `Migration() state.Migration` named module `research-fetch` (embedded `migrations/*.sql`, table `fetch_log`), registered
  with `state.AsMigration`. `Module` provides `Fetcher`, `Log` and the migration.

`internal/research/tools`:

- `Service`: `NewService(r *router.Router, f *fetch.Fetcher, l *fetch.Log, a *audit.Logger, opts ...Option)` (options
  `WithSessionID`, `WithClock`, `WithPersistTimeout` default 2 s); methods `Search(ctx, class provider.Class, in SearchInput)
  (SearchOutput, error)` and `Fetch(ctx, in FetchInput) (FetchOutput, error)`. The default session id is generated once per
  `Service` (one process is one MCP connection); a `session_id` argument overrides it.
- `SearchInput{Query string "query"; Limit int "limit"; Library string "library"; Version string "version"}` (library and
  version only for docs); `SearchOutput{Items []Item; ServedBy string "served_by"; Failures []Failure "failures";
  EstimatedCost Cost "estimated_cost"; Notes []string "notes"}` where `Item{URL, Title, Snippet, Provider "provider",
  RetrievedAt "retrieved_at" (RFC 3339)}`.
- `FetchInput{URL string "url"; SessionID string "session_id"}`; `FetchOutput{URL, FinalURL "final_url", Title, Text, ContentHash
  "content_hash", ContentType "content_type", Status string; Truncated bool; SessionID "session_id"; FetchedAt "fetched_at"}`.
- MCP tools `research_web_search`, `research_docs_search`, `research_code_search`, `research_paper_search`,
  `research_fetch` (constructors registered with `mcp.AsTool`, `Write: false`); input schemas are strict
  (`additionalProperties: false`, `query` required, `limit` integer 1..50, `url` required); output schemas list all
  fields. A failed routing returns `*mcp.ToolError` whose text is `all providers failed: <id>: <reason>; ...` (or
  `no provider for class <class>`); a rejected fetch URL returns a `*mcp.ToolError` naming the reason code
  (`scheme`, `private-address`, `redirects`, `http-status`).
- CLI group `research` (cobra, registered with `cli.AsCommand`, group title `research`):
  `clodus research web-search|docs-search|code-search|paper-search <query> [--limit N] [--library L --version V] [--json]` and
  `clodus research fetch <url> [--session S] [--json]`. With `--json` the command prints the same JSON object as the
  matching MCP tool result (`structuredContent`), on stdout, one line; without it a short human-readable listing. Errors
  go to stderr with exit code 1 (usage errors 2).
- Audit: every research tool call writes one audit event `Event{Tool: <tool name>, ArgsHash: audit.HashArgs(args),
  Status: ok|error|cancelled}` through a persistence context detached from request cancellation
  (`context.WithoutCancel` plus `WithPersistTimeout`).

`internal/mcp`:

- `ToolError{Text string}` implementing `error` (`Error()` returns `Text`); `mcp.NewToolError(text string) *ToolError`.
  `bind` surfaces it as an `isError` result with `Text` only.

`internal/research`:

- `Module = fx.Module("research", rconfig.Module, provider.Module, router.Module, fetch.Module, tools.Module)`,
  appended to `app.Module`. `rconfig.Module` provides `Settings` from the loaded `*config.Config`.

## Planned Traceability

Test ids are `<file>::<full test name>`; the test author finalizes names in `vc-02-test-plan.md`. Paths are relative to
`internal/research/` unless a full path is given. Target: changed-line coverage >= 0.8 in the first test set, so every
error branch below has its own test; end-to-end subprocess tests do not count towards coverage.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `provider-port-and-registry#AC-1` | `provider/registry_test.go` :: `TestRegistry_ListsRegisteredProviderWithDescriptor`, `TestRegistry_ListViaFxModule` | direct and through an fx app with `AsProvider` |
| `provider-port-and-registry#AC-2` | `router/router_test.go` :: `TestRouter_ServesWithProviderRegisteredOnlyInTest` | provider type declared in the test package, no production edit |
| `provider-port-and-registry#AC-3` | `provider/registry_test.go` :: `TestRegistry_DisablesKeyedProviderWithoutCredential`, `TestRegistry_KeyedProviderWithCredentialEnabled`, `TestRegistry_ResolverErrorOtherThanNotFoundIsPropagated` | fake resolver; `secrets.ErrNotFound` -> `no-credential` |
| `provider-port-and-registry#AC-4` | `provider/registry_test.go` :: `TestRegistry_DisablesProviderNotInConfig`, `TestRegistry_EnabledOrderFollowsConfigOrder`, `TestRegistry_DuplicateIDFails` | |
| `class-routing-and-fallback#AC-1` | `router/router_test.go` :: `TestRoute_FirstEnabledProviderServes` | |
| `class-routing-and-fallback#AC-2` | `router/router_test.go` :: `TestRoute_FallsBackOnError`, `TestRoute_FallsBackOnTimeout`, `TestRoute_RateLimitedRetriesOnceThenFallsBack`, `TestRoute_RateLimitedRecoversAfterRetry`, `TestRoute_FallsBackOnQuotaExhausted`, `TestRoute_FallsBackOnEmptyResult`, `TestRoute_ParentCancellationStopsWithoutFallback` | table over reasons; sleep injected |
| `class-routing-and-fallback#AC-3` | `router/router_test.go` :: `TestRoute_AllFailedListsEachProviderAndReason`, `TestRoute_NoProviderForClass`; `tools/tools_test.go` :: `TestTool_AllFailedReturnsIsErrorWithProviderList` | the MCP half goes through an in-memory client |
| `class-routing-and-fallback#AC-4` | `router/router_test.go` :: `TestRoute_DecoratorsRunInRegistrationOrderBeforeEachAttempt`, `TestRoute_DecoratorRejectionFallsBack`; `router/fx_test.go` :: `TestRouter_DecoratorsFromFxGroupKeepRegistrationOrder` | the fx test fails the bolt if group order is not stable |
| `class-routing-and-fallback#EC-1` | `router/router_test.go` :: `TestRoute_ProviderContextCancelledOnTimeout` | the provider observes `ctx.Done()` |
| `research-tools-mcp-and-cli#AC-1` | `tools/tools_test.go` :: `TestTools_ListedWithStrictSchemas`; `internal/app/research_test.go` :: `TestRun_ResearchCommandsRegistered`; `cmd/clodus/research_e2e_test.go` :: `TestE2E_ServeMCPListsResearchTools` | e2e on the built binary |
| `research-tools-mcp-and-cli#AC-2` | `tools/tools_test.go` :: `TestSearch_ItemFieldsAndResultEnvelope`, `TestSearch_RejectsUnknownArgumentAndOutOfRangeLimit`, `TestSearch_OutputValidatesAgainstOutputSchema` | |
| `research-tools-mcp-and-cli#AC-3` | `tools/commands_test.go` :: `TestCLI_JSONEqualsMCPResult` (all four search tools and fetch), `TestCLI_TextOutput`, `TestCLI_ErrorGoesToStderrWithExitCode1` | same fake providers behind both |
| `research-tools-mcp-and-cli#AC-4` | `tools/tools_test.go` :: `TestDocs_VersionPassedToVersionAwareProvider`, `TestDocs_VersionIgnoredWithNote` | |
| `research-tools-mcp-and-cli#EC-1` | `tools/cancel_test.go` :: `TestSearch_CancelledCallStillWritesAuditEntry`, `TestFetch_CancelledAfterBodyReadStillStoresLogRow`, `TestFetch_CancelledMidTransferStoresNoRow`, `tools/tools_test.go` :: `TestTools_StdinCloseCancelsInFlightCall` | the last drives `mcp.Serve` with a closing in-memory transport |
| `research-tools-mcp-and-cli#EC-2` | `tools/tools_test.go` :: `TestTool_AllFailedMessageHasNoPathsOrStack` | |
| `page-fetch-and-fetch-log#AC-1` | `fetch/fetch_test.go` :: `TestFetch_HTMLReturnsMainContentTitleFinalURLHashAndFlag`, `TestFetch_FollowsRedirectsAndReportsFinalURL`, `TestFetch_PlainText`, `TestFetch_HTTPErrorStatus`, `TestExtract_PrefersArticleOverNavigation` | httptest + recorded HTML fixtures in `fetch/testdata` |
| `page-fetch-and-fetch-log#AC-2` | `fetch/log_test.go` :: `TestLog_RecordsEntryPerSession`, `TestLog_MigrationAppliedOnOpen`; `tools/tools_test.go` :: `TestFetchTool_WritesFetchLogRow` | real `state.Open` in `t.TempDir()` |
| `page-fetch-and-fetch-log#AC-3` | `fetch/fetch_test.go` :: `TestFetch_RejectsNonHTTPSchemes` (file, ftp, gopher, javascript, data, empty host), `TestFetch_RejectsPrivateAddresses` (loopback, RFC 1918, link-local, metadata, IPv6 loopback, ULA, IPv4-mapped), `TestFetch_RejectsRedirectToPrivateAddress`, `TestFetch_RejectsRedirectToNonHTTPScheme`, `TestFetch_RedirectLimit`, `TestFetch_IgnoresProxyEnvironment`; `fetch/policy_test.go` :: `TestPublicOnly_Table` | the loopback httptest server is allowed only in positive tests through `WithPolicy` |
| `page-fetch-and-fetch-log#AC-4` | `fetch/fetch_test.go` :: `TestFetch_PDFIsUnsupportedContentWithType`, `TestFetch_BinaryContentTypeUnsupported`; `tools/tools_test.go` :: `TestFetchTool_UnsupportedContentStillLogged` | this bolt chooses "result states `unsupported-content`" |
| `page-fetch-and-fetch-log#EC-1` | `fetch/fetch_test.go` :: `TestFetch_TruncatesAtLimitAndSetsFlag`, `TestFetch_TruncationKeepsUTF8`, `TestFetch_LimitAppliesToDecodedGzipBody` | |
| `mcp-hardening#AC-1` | `internal/mcp/tool_error_test.go` :: `TestServer_ToolErrorIsSurfacedWithIsError`, `TestServer_OtherErrorsStayMasked`, `TestServer_WrappedToolErrorIsSurfaced` | |
| `mcp-hardening#AC-2` | `internal/mcp/encode_failure_test.go` :: `TestServer_EncodeFailureIsLogged` | handler returns a value with NaN or a channel |
| `mcp-hardening#AC-3` | `internal/mcp/args_canonical_test.go` :: `TestServer_DuplicateKeysRejected`, `TestServer_CaseCollidingKeysRejected`, `TestServer_HandlerReceivesValidatedValue` | |
| module wiring | `internal/research/module_test.go` :: `TestModule_GraphValidates`, `TestModule_SettingsFromConfigFile`, `TestModule_UnknownConfigKeyRejected`; `config/config_test.go` :: `TestLoad_DefaultsAndOverrides`, `TestLoad_UnknownKeyNamesPath` | supports AC-1 of provider and tools stories |
| (end-to-end) | `cmd/clodus/research_e2e_test.go` :: `TestE2E_ResearchFetchRejectsPrivateAddress` | built binary; not counted for coverage |

Manual criteria: none.

## Properties

- `class-routing-and-fallback#AC-1`/`#AC-2`: For any ordered list of providers with arbitrary outcomes (success, error,
  timeout, rate-limited, quota-exhausted, empty), `Route` SHALL name as `served_by` the first provider that succeeds with a
  non-empty result, SHALL list in `failures` exactly the providers before it in routing order with their reasons, and
  SHALL return `AllFailedError` listing every provider once when none succeeds.
- `class-routing-and-fallback#AC-4`: For any number of decorators, `Route` SHALL call every decorator exactly once per
  provider attempt, in registration order, before that attempt's `Search`.
- `page-fetch-and-fetch-log#AC-3`: For any IP address in a loopback, private, link-local, unspecified, multicast, CGNAT or
  metadata range, in IPv4 or IPv4-mapped IPv6 form, `PublicOnly.Allow` SHALL return false.
- `page-fetch-and-fetch-log#EC-1`: For any body and limit L >= 1, `Fetch` SHALL set `Truncated` if and only if the body
  is longer than L, and SHALL never return text longer than L bytes.
- `research-tools-mcp-and-cli#AC-3`: For any query and any provider outcome, the JSON printed by the CLI SHALL equal the
  JSON of the MCP result for the same input.

## Security Surface

- Entry points: MCP `tools/call` arguments of the five research tools (validated against strict schemas before the
  handler); CLI arguments of `clodus research ...`; `.clodus/config.yaml` section `research`; `url` supplied by the model
  or user for `research_fetch`; provider responses (untrusted content: URLs, titles and snippets are returned to the
  client, never fetched or executed by the router).
- Trust boundaries: client -> tool arguments; network -> fetched page bytes (HTML parsed by go-readability, never
  executed); provider adapter -> router (results and errors); redirect hops from a public host into internal networks;
  DNS answers that change between validation and connection (rebinding).
- Sinks: outbound HTTP connections of the fetcher (SSRF: scheme allow-list http/https, address policy applied to the
  dialled address of every hop, redirect limit, proxy environment ignored, decoded-size limit against decompression
  bombs, request timeout); `state.db` table `fetch_log` (normalized text, bounded by the size limit; parameterized SQL);
  `.clodus/audit.log` (tool name, argument hash, status; no query text or URL); stderr log (no URLs with credentials, no
  page content, no provider credentials); MCP error text (`ToolError` carries provider ids and reason codes only, never
  provider error messages that may contain URLs, keys or paths); credential resolution for keyed providers (values are
  never logged, never put in errors).

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `go` | Bolt frontmatter override; `memory-bank/verification.yaml` default is `ts` |
| `stub_files` | 17 files listed under Scope | Declared in `bolt.md` before `aidlc-gate init`, as the gate reads them only at init |
| `thresholds.changed_line_coverage` | 0.8 (project default, unchanged) | Planned tests cover every error branch; e2e tests excluded from the figure |
| `max_rounds` | 3 (project default, unchanged) | none |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; none. Constraints from standards: `tech-stack.md`
(credentials only from env or keychain), `coding-standards.md` (bilingual comments, strict `golangci-lint`, interfaces
declared in the consuming package, errors wrapped with `%w`, no logging and returning the same error, boundaries log),
`system-architecture.md` (`cli` and `mcp` carry no domain logic: the research packages own the logic and register
through `cli.AsCommand` / `mcp.AsTool`; audit log without content), `data-stack.md` (goose migrations per module,
embedded `fs.FS`).

Decisions made in this plan:

- Extraction: `github.com/go-shiori/go-readability` (MIT) for HTML main content, with `golang.org/x/net` (BSD-3-Clause)
  for HTML parsing; its transitive modules `github.com/go-shiori/dom` (MIT), `github.com/andybalholm/cascadia`
  (BSD-2-Clause), `github.com/araddon/dateparse` (MIT) and `github.com/gogs/chardet` (MIT) are pinned in `go.sum`.
  Licenses were read from the module cache. Versions are pinned by the stub `go.mod`; `golang.org/x/net` is raised to the
  version already present in the module cache (v0.58.0) if the resolver picks an older one. Remote extraction services
  (Jina Reader, Firecrawl) are not used by this bolt, so no page content leaves the machine.
- PDF: the result states `unsupported-content` with the content type (the second alternative of
  `page-fetch-and-fetch-log#AC-4`); PDF text extraction can be added later without an interface change.
- HTTP 4xx/5xx on fetch is an error (`ErrHTTPStatus`), not a page; the fetch log records successful and
  `unsupported-content` fetches only.
- The fetch tool is not a write tool (`Write: false`): it writes a local cache row only, so it stays available with
  `--read-only`.
- The default session id is one per process because `clodus serve --mcp` is one process per connection; a client may
  pass `session_id`.
- Estimated cost of a search is the `PerCallUSD` of the serving provider; failed attempts add nothing here (spend
  accounting belongs to `research-gateway-budget`).
- Behaviour on stdin close (`research-tools-mcp-and-cli#EC-1`): the SDK cancels handler contexts; research handlers stop
  network work at once and persist the audit entry and a completed fetch log row on a detached context bounded by
  `WithPersistTimeout`. This resolves `f-0dbcd0d52c66` for research tools; `mcp-stdio-server#EC-1` keeps reading (b)
  (calls are cancelled, the server exits after they return or `DrainTimeout`).
- Open follow-up (not changed here): `f-2c9faa38a0cf` (`app.Run` builds the fx graph twice).
