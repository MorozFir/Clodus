---
stage: plan
bolt: research-gateway-guard
created: 2026-10-10T18:10:00Z
---

# Plan - research-gateway

## Objective

Deliver the outbound guard of the research gateway: a gitleaks-style secret scan and a repository code-fragment scan
applied to every provider attempt (including the retry after HTTP 429) and to fetched URLs, `security.local_only`
mode, the `security.provider_allowlist` and a per-attempt audit line of every external provider call. Covers stories
`outbound-secret-guard`, `outbound-code-fragment-guard` and `local-only-and-audit`. The guard attaches through the
decorator mechanism of `research-gateway-routing` (`router.AsDecorator`); the router gains two additive hooks
(reason of a rejection, attempt observer) that `research-gateway-rate-limits` reuses.

## Criteria

### outbound-secret-guard

- `outbound-secret-guard#AC-1`: **Given** a query containing a string matching a secret rule (gitleaks-style), **When** an external provider would be called, **Then** the call is rejected with reason `secret-detected` and the rule id, without echoing the secret
- `outbound-secret-guard#AC-2`: **Given** a clean query, **When** guarded, **Then** it passes unchanged
- `outbound-secret-guard#AC-3`: **Given** a URL with a secret in its query string, **When** fetched, **Then** it is rejected the same way
- `outbound-secret-guard#EC-1`: false positive on a hash-like token -> documented allow-list pattern in config

### outbound-code-fragment-guard

- `outbound-code-fragment-guard#AC-1`: **Given** a query with a contiguous fragment of at least `research.guard.max_code_fragment` characters (default 80) that occurs verbatim in a tracked file, **When** guarded, **Then** it is rejected with reason `code-fragment` and the file path
- `outbound-code-fragment-guard#AC-2`: **Given** a query with a short identifier (function or package name), **When** guarded, **Then** it passes
- `outbound-code-fragment-guard#AC-3`: **Given** a repository change, **When** the next query is guarded, **Then** the fragment index reflects the current tracked files
- `outbound-code-fragment-guard#EC-1`: very large repository -> index build bounded; files over size limit and binary files skipped

### local-only-and-audit

- `local-only-and-audit#AC-1`: **Given** `security.local_only: true`, **When** any research tool is called, **Then** no external request is made and the result states `local-only`
- `local-only-and-audit#AC-2`: **Given** an external provider call, **When** it completes or fails, **Then** an audit line records tool, provider, argument hash, status and cost without query content
- `local-only-and-audit#AC-3`: **Given** a provider not in `security.provider_allowlist` when the list is set, **When** routed, **Then** it is skipped with reason `not-allowed`
- Edge cases: `none` (the story states "Covered by the acceptance criteria")

### local-default (plan-defined, CP-A decision of 2026-10-10)

Local-only means "no direct calls to third-party public APIs". Self-hosted services stay usable (SearXNG itself still
queries the internet on its own; that traffic is outside the control of the gateway).

- `local-default#AC-1`: **Given** `security.local_only: true` and `security.local_providers` not set, **When** a provider whose adapter reports a base URL that resolves only to loopback, private-network (RFC 1918, unique-local) or link-local addresses is routed, **Then** it is not rejected with `local-only` and is not audited as an external call
- `local-default#AC-2`: **Given** the same mode and a provider whose base URL resolves to a public address (or to no address, or to a mix that includes a public address), or that reports no base URL, **When** routed, **Then** it is rejected with `local-only`
- `local-default#AC-3`: **Given** `security.local_providers` set explicitly (also to an empty list), **When** routed, **Then** exactly the listed ids are exempt and the base-URL default is not consulted

### carry-over (from research-gateway-routing, plan-defined)

- `carry-over#AC-1` (router behaviour, vc-03 notes of `research-gateway-routing`): **Given** the one retry after HTTP 429, **When** the router repeats the provider call, **Then** the guard decorators run again before that second attempt (the secret, fragment, local-only and allow-list checks apply to EVERY provider attempt)

### router-hooks (plan-defined, approved scope extension; shared with `research-gateway-rate-limits`)

These criteria are not in a story file. They exist because the router collapses every decorator error into reason
`rejected` and has no post-attempt callback, so `class-routing-and-fallback#AC-2` style reasons and the audit line of
`local-only-and-audit#AC-2` cannot be produced by a decorator alone. Behaviour for existing callers is unchanged.

- `router-hooks#AC-1`: **Given** a decorator error (also wrapped) implementing `interface{ FailureReason() string }` with a non-empty value, **When** the attempt is rejected, **Then** `Failure.Reason` is that value; **Given** any other decorator error, **Then** the reason stays `rejected`
- `router-hooks#AC-2`: **Given** observers registered through `router.AsObserver`, **When** a provider attempt ends (served, failed or rejected by a decorator), **Then** every observer runs once per attempt, in registration order, with the attempt, `Outcome{Reason, Called, Cost}` (`Reason` empty when the provider served; `Called` false when a decorator rejected the attempt; `Cost` the estimated cost of a served attempt, zero otherwise); the retry after a rate limit is a separate attempt and is observed separately
- `router-hooks#AC-3`: **Given** an observer that returns an error, **When** the attempt ends, **Then** the call fails with that error (wrapped) and no further attempt is made; **Given** a nil observer constructor result, **Then** the application fails to build with `ErrInvalidObserver` (same rule as `ErrInvalidDecorator`)

### audit-fields (plan-defined, approved scope extension)

- `audit-fields#AC-1`: **Given** an audit event with `Provider` set, **When** it is written, **Then** the JSON line additionally carries `provider` and `cost_usd` (also when the cost is 0); **Given** an event without `Provider`, **Then** the line is byte-for-byte what it was before (`ts`, `tool`, `args_hash`, `status`)

### fetch-guard (plan-defined, approved scope extension)

- `fetch-guard#AC-1`: **Given** an optional guard injected into the tools service, **When** `research_fetch` is called, **Then** the guard checks the URL before the fetcher is called; a rejection returns a `*mcp.ToolError` `fetch rejected: <reason>` when the error implements `FailureReason() string` (no fetch request, no fetch log row, one audit event with status `error`); without a guard behaviour is unchanged

### settings (plan-defined)

- `settings#AC-1`: **Given** `research.guard.max_code_fragment` and `research.guard.secret_allowlist` in the `research` section, **When** configuration is loaded, **Then** they are decoded (defaults 80 and empty); a `max_code_fragment` below 20 and an allow-list entry that is not a valid regular expression fail the load naming the key, without echoing a literal value of the allow-list
- `settings#AC-2`: **Given** the section `security` with `local_only`, `provider_allowlist` and `local_providers`, **When** the guard module is built, **Then** they are decoded over defaults (false, empty, not set) and unknown keys are rejected with the key path; `local_providers: []` is distinguishable from an absent key

## Scope

Profile: `go` (bolt frontmatter override).

- `production_globs`: `cmd/**/*.go`, `internal/**/*.go`, `pkg/**/*.go` (profile defaults).
- `test_globs`: `**/*_test.go`, `**/testdata/**`, `**/testutil/**`, `**/testhelpers/**` (profile defaults). Test doubles go
  into `internal/research/guard/*_test.go`; the shared provider double in `internal/research/testutil` is reused, not edited
  (it is owned by `research-gateway-routing`).
- `stub_files` (declared in `bolt.md` before `aidlc-gate init`; bodies return zero values or `ErrNotImplemented`):
  - new: `internal/research/guard/{module,settings,secrets,fragments,policy,guard,observer}.go`,
    `internal/research/router/observer.go`, `internal/research/tools/fetchguard.go`
  - existing files that gain declarations the tests compile against: `internal/research/router/{router,decorator}.go`,
    `internal/audit/audit.go` (`Event.Provider`, `Event.CostUSD`), `internal/research/config/config.go`
    (`Settings.Guard`), `internal/research/tools/service.go` (service field and params)
  - production-only change without stub: `internal/research/module.go` (adds `guard.Module`)
- Owned-path extensions approved by the coordinator for the human (2026-10-10): `internal/research/router/**`,
  `internal/audit/**`, `internal/research/config/**`, `internal/research/tools/service.go` and their tests;
  `internal/research/module.go` and the new `internal/research/tools/fetchguard.go` are the direct consequence and are
  confirmed at this checkpoint.

### Public interfaces

`internal/research/guard` (package `guard`):

- `Settings{LocalOnly bool "local_only"; ProviderAllowlist []string "provider_allowlist"; LocalProviders []string "local_providers"}`;
  `SectionName = "security"`; `LoadSettings(c *config.Config) (Settings, error)` (strict section decoding).
  `local_providers` names provider ids that run on the machine or in the closed network (self-hosted backends); they stay
  usable in local-only mode and are not audited as external calls. When the key is absent (nil slice) the default applies:
  a provider is local when its adapter implements `BaseURL() string` (self-hosted adapters such as SearXNG, Crawl4AI,
  Firecrawl and the local extraction backend do) and the host of that URL resolves only to loopback, private-network
  (`netip.Addr.IsPrivate`, unique-local included) or link-local addresses: a literal IP is classified directly, a name goes
  through the resolver (`WithResolver`, default `net.DefaultResolver`); resolution failure, a public address in the answer or
  a missing `BaseURL` means "not local". When the key is present (also `[]`) exactly the listed ids are local.
- Reasons: `ReasonSecretDetected = "secret-detected"`, `ReasonCodeFragment = "code-fragment"`, `ReasonLocalOnly = "local-only"`,
  `ReasonNotAllowed = "not-allowed"`. A rejection is a `*Violation{Reason string; Detail string}`; its
  `FailureReason()` returns `Reason` for rules without detail, `secret-detected:<rule-id>` and `code-fragment:<path>` otherwise;
  `Error()` is `guard: <FailureReason()>` and never contains the matched text; `errors.Is(err, ErrViolation)`.
- `Rule{ID string; Pattern *regexp.Regexp}`; `DefaultRules() []Rule` (gitleaks-style set: AWS access key id and secret key,
  GitHub tokens, GitLab tokens, Slack tokens, Google API key, Stripe keys, JWT, private key block header, generic
  `api_key|secret|token|password = "<20+ chars>"` assignment, bearer token, URL with embedded credentials);
  `NewDetector(rules []Rule, allow []*regexp.Regexp) *Detector`; `(*Detector).Scan(text string) (ruleID string, found bool)`;
  a match that also matches an allow-list pattern is ignored.
- `FileSource` interface (declared here): `List(ctx context.Context) ([]string, error)` (tracked files, repository-relative)
  and `Read(path string, limit int64) ([]byte, error)`; `GitSource{Dir string}` runs `git ls-files -z` in `Dir`.
- `Index`: `NewIndex(src FileSource, minFragment int, opts ...IndexOption) *Index`; options `WithMaxFileBytes`
  (default 1 MiB), `WithMaxTotalBytes` (default 64 MiB), `WithClock` is not needed; `(*Index).Find(ctx, text string) (path string, found bool, err error)`.
  The index is built lazily on the first `Find`, refreshed when the set or the content of tracked files changed (change
  detection by path, size, modification time; unchanged files are reused by content hash), skips binary files (NUL byte
  in the first 8 KiB) and files over the size limit, stops reading at the total limit. Matching is on whitespace-normalized
  text: a query fragment of `minFragment` or more normalized characters that occurs in the normalized content of a
  tracked file is a hit; the shortest queries (shorter than `minFragment` after normalization) never hit.
- `Guard`: `New(d *Detector, idx *Index, p *Policy) *Guard`; `(*Guard).CheckQuery(ctx, q provider.Query) error` (secret
  scan of `Text`, `Library`, `Version`, then fragment scan of `Text`); `(*Guard).CheckFetch(ctx, rawURL string) error`
  (local-only check, then secret scan of the whole URL, which includes the query string, userinfo and fragment, and of its
  percent-decoded form); `(*Guard).Decorator() router.Decorator` (local-only, allow-list, then `CheckQuery`; applied to
  providers that are not in `local_providers` only for the local-only rule, and always for the secret and fragment rules
  because even a self-hosted backend may forward queries; see Decisions).
- `Policy`: `NewPolicy(s Settings, ep EndpointSource, opts ...PolicyOption) *Policy`; `(*Policy).Allow(ctx, desc provider.Descriptor) error`
  (local-only first, then allow-list); `(*Policy).IsLocal(ctx, desc provider.Descriptor) bool` (the rule above; used by the
  audit observer); `EndpointSource` interface (declared here): `BaseURL(providerID string) (string, bool)`;
  `NewRegistryEndpoints(reg *provider.Registry) EndpointSource` asks the enabled provider instances for `BaseURL() string`
  (optional method, no change to the provider port). Lives in `policy.go`.
- `AuditObserver`: `NewAuditObserver(l *audit.Logger, p *Policy, opts ...ObserverOption) router.Observer`; for each attempt with
  `Outcome.Called` and a provider that is not local (`Policy.IsLocal`) writes `audit.Event{Tool: "research_<class>_search", ArgsHash:
  audit.HashArgs(class, provider id, query fields), Status: "ok" | <failure reason>, Provider: <id>, CostUSD: <cost>}` on a
  context detached from cancellation and bounded by a persist timeout (default 2 s).
- `Module = fx.Module("research-guard", ...)` provides `Settings`, the detector from `rconfig.Settings.Guard`, the index over
  `GitSource{Dir: "."}`, the `Guard`; registers the decorator with `router.AsDecorator`, the observer with `router.AsObserver`
  and provides the guard as `tools.FetchGuard`.

`internal/research/router`:

- `FailureReason() string` contract (`router-hooks#AC-1`); `Observer func(ctx context.Context, a Attempt, o Outcome) error`;
  `Outcome{Reason string; Called bool; Cost Cost}`; `ObserversGroup = "clodus.research.observers"`;
  `AsObserver(ctor any) fx.Option` (same shape and ordering rule as `AsDecorator`); `ErrInvalidObserver`;
  `WithObservers(...Observer)` option; `Params` collects the group.

`internal/audit`: `Event{Tool, ArgsHash, Status, Provider string; CostUSD float64}` (`audit-fields#AC-1`).

`internal/research/config`: `GuardSettings{MaxCodeFragment int "max_code_fragment"; SecretAllowlist []string "secret_allowlist"}` and
`Settings.Guard GuardSettings "guard"`; defaults 80 and empty; validation in `Load`.

`internal/research/tools`: `FetchGuard interface{ CheckFetch(ctx context.Context, rawURL string) error }` (declared in
`fetchguard.go`, consumed by `Service`); `WithFetchGuard(FetchGuard) Option`; `ServiceParams.FetchGuard` optional in fx.

## Planned Traceability

Test ids are `<file>::<full test name>`; the test author finalizes names in `vc-02-test-plan.md`. Paths are relative to
`internal/research/` unless a full path is given. Target: changed-line coverage >= 0.8 in the first test set, so every
error branch has its own test; e2e subprocess tests do not count. Subtests use static names (the stability gate re-runs
them by name). The rate-limit retry is driven by the router with an injected sleep (`router.WithSleep`).

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `outbound-secret-guard#AC-1` | `guard/secrets_test.go` :: `TestDetector_FlagsEachDefaultRule` (one fixture per rule id, static subtest names), `TestDetector_ReportsRuleIDOnly`; `guard/guard_test.go` :: `TestCheckQuery_SecretRejectedWithRuleID`, `TestCheckQuery_ErrorDoesNotEchoSecret`, `TestCheckQuery_SecretInLibraryOrVersionRejected`; `guard/decorator_router_test.go` :: `TestRouter_SecretQueryFailsWithSecretDetectedReason`, `TestTool_SecretQueryResultNamesRuleWithoutSecret` | the router test uses the real `router.Router`, the tool test the real `tools.Service`; the message must not contain the secret value |
| `outbound-secret-guard#AC-2` | `guard/guard_test.go` :: `TestCheckQuery_CleanQueryPasses`, `TestCheckQuery_UUIDAndShaLikeTokensDoNotMatchDefaultRules` | pass means nil error; the query value reaching the provider equals the input |
| `outbound-secret-guard#AC-3` | `guard/guard_test.go` :: `TestCheckFetch_SecretInQueryStringRejected`, `TestCheckFetch_SecretInUserinfoRejected`, `TestCheckFetch_SecretPercentEncodedRejected`, `TestCheckFetch_CleanURLPasses`; `tools/fetchguard_test.go` :: `TestFetch_GuardRejectionIsToolErrorWithoutRequest` | the fetcher double records zero requests; no fetch log row |
| `outbound-secret-guard#EC-1` | `guard/secrets_test.go` :: `TestDetector_AllowlistSuppressesMatchingToken`, `TestDetector_AllowlistDoesNotSuppressOtherSecret`; `config/guard_config_test.go` :: `TestLoad_GuardAllowlistDecoded`, `TestLoad_InvalidAllowlistPatternNamesKey` | documented pattern in `research.guard.secret_allowlist` |
| `outbound-code-fragment-guard#AC-1` | `guard/fragments_test.go` :: `TestIndex_FindsVerbatimFragmentAtThreshold`, `TestIndex_FindsFragmentWithDifferentWhitespace`, `TestIndex_ReportsFirstTrackedPath`, `TestIndex_FragmentOneBelowThresholdPasses`; `guard/guard_test.go` :: `TestCheckQuery_CodeFragmentRejectedWithPath`, `TestCheckQuery_ConfiguredThresholdApplies`; `guard/git_source_test.go` :: `TestGitSource_ListsTrackedFilesOnly` | `git` against a temporary repository created in the test (`git init`, no network); untracked files are not indexed |
| `outbound-code-fragment-guard#AC-2` | `guard/guard_test.go` :: `TestCheckQuery_ShortIdentifierPasses`, `TestCheckQuery_PackageNamePasses` | |
| `outbound-code-fragment-guard#AC-3` | `guard/fragments_test.go` :: `TestIndex_ReflectsAddedFile`, `TestIndex_ReflectsEditedFile`, `TestIndex_ReflectsRemovedFile`, `TestIndex_UnchangedFilesNotReread` | counting `FileSource` double |
| `outbound-code-fragment-guard#EC-1` | `guard/fragments_test.go` :: `TestIndex_SkipsFilesOverSizeLimit`, `TestIndex_SkipsBinaryFiles`, `TestIndex_StopsAtTotalLimit`, `TestIndex_ListError`, `TestIndex_ReadErrorSkipsFile`, `TestIndex_ContextCancelled` | bounded build; list error is returned, a single unreadable file is skipped |
| `local-only-and-audit#AC-1` | `guard/policy_test.go` :: `TestPolicy_LocalOnlyRejectsExternalProvider`, `TestPolicy_LocalOnlyAllowsExplicitLocalProvider`; `guard/guard_test.go` :: `TestCheckFetch_LocalOnlyRejected`; `guard/decorator_router_test.go` :: `TestRouter_LocalOnlyNoProviderCalledAndFailureStatesLocalOnly`, `TestTool_LocalOnlyResultStatesLocalOnly`, `TestTool_LocalOnlyFetchRejected` | provider doubles count calls (zero); the tool error text contains `local-only` for every provider |
| `local-default#AC-1` | `guard/policy_test.go` :: `TestPolicy_LocalOnlyDefaultExemptsLoopbackBaseURL`, `TestPolicy_LocalOnlyDefaultExemptsPrivateBaseURL`, `TestPolicy_LocalOnlyDefaultExemptsLinkLocalAndULA`, `TestPolicy_LocalOnlyDefaultResolvesName` | resolver double; provider doubles implement `BaseURL()` |
| `local-default#AC-2` | `guard/policy_test.go` :: `TestPolicy_LocalOnlyRejectsPublicBaseURL`, `TestPolicy_LocalOnlyRejectsMixedAnswer`, `TestPolicy_LocalOnlyRejectsResolutionFailure`, `TestPolicy_LocalOnlyRejectsProviderWithoutBaseURL`, `TestPolicy_LocalOnlyRejectsMalformedBaseURL` | |
| `local-default#AC-3` | `guard/policy_test.go` :: `TestPolicy_ExplicitLocalProvidersOverrideDefault`, `TestPolicy_EmptyExplicitListExemptsNothing`, `TestPolicy_ExplicitListExemptsPublicBaseURLProvider`; `guard/endpoints_test.go` :: `TestRegistryEndpoints_ReportsBaseURLOfEnabledProviders` | |
| `local-only-and-audit#AC-2` | `guard/observer_test.go` :: `TestAuditObserver_WritesLineForServedCall`, `TestAuditObserver_WritesLineForFailedCall`, `TestAuditObserver_LineHasNoQueryContent`, `TestAuditObserver_SkipsRejectedAttempt`, `TestAuditObserver_SkipsLocalProvider`, `TestAuditObserver_WritesAfterCancellation`, `TestAuditObserver_WriteFailureIsReturned`, `TestAuditObserver_RetryAfterRateLimitIsSeparateLine`; `audit/provider_fields_test.go` :: `TestWrite_ProviderEventHasProviderAndCost`, `TestWrite_ZeroCostIsWritten`, `TestWrite_EventWithoutProviderUnchanged` | real `audit.Logger` in `t.TempDir()`; the file is read and searched for the query text (absent) |
| `local-only-and-audit#AC-3` | `guard/policy_test.go` :: `TestPolicy_AllowlistSkipsProviderNotListed`, `TestPolicy_EmptyAllowlistAllowsAll`, `TestPolicy_AllowlistedProviderPasses`; `guard/decorator_router_test.go` :: `TestRouter_NotAllowedProviderSkippedNextServes` | fallback continues to the next provider; failure reason `not-allowed` |
| `carry-over#AC-1` | `guard/decorator_router_test.go` :: `TestRouter_GuardRunsBeforeRetryAfterRateLimit`, `TestRouter_GuardRejectionOnRetryStopsSecondCall` | the first call is rate-limited; the guard double/real guard is called twice; a rejection on the second pass prevents the second provider call (the guard state changes between attempts) |
| `router-hooks#AC-1` | `router/reason_test.go` :: `TestRoute_DecoratorFailureReasonUsed`, `TestRoute_WrappedFailureReasonUsed`, `TestRoute_PlainDecoratorErrorStaysRejected`, `TestRoute_EmptyFailureReasonStaysRejected` | |
| `router-hooks#AC-2` | `router/observer_test.go` :: `TestRoute_ObserverSeesServedAttempt`, `TestRoute_ObserverSeesFailedAttemptWithReason`, `TestRoute_ObserverSeesRejectedAttemptNotCalled`, `TestRoute_ObserverSeesRetryAsSeparateAttempt`, `TestRoute_ObserversRunInRegistrationOrder`, `router/observer_fx_test.go` :: `TestRouter_ObserversFromFxGroupKeepRegistrationOrder` | cost of a served per-call provider is reported |
| `router-hooks#AC-3` | `router/observer_test.go` :: `TestRoute_ObserverErrorFailsCall`, `router/observer_fx_test.go` :: `TestAsObserver_NilObserverFailsBuild`, `TestAsObserver_InvalidConstructorFails` | |
| `audit-fields#AC-1` | see `local-only-and-audit#AC-2` (audit tests) | |
| `fetch-guard#AC-1` | `tools/fetchguard_test.go` :: `TestFetch_GuardRejectionIsToolErrorWithoutRequest`, `TestFetch_GuardPassesThrough`, `TestFetch_GuardErrorWithoutReasonIsInternal`, `TestFetch_NoGuardUnchanged`, `TestFetch_RejectedFetchStillAudited` | |
| `settings#AC-1` | `config/guard_config_test.go` :: `TestLoad_GuardDefaults`, `TestLoad_GuardOverrides`, `TestLoad_MaxCodeFragmentTooSmallFails`, `TestLoad_InvalidAllowlistPatternNamesKey` | |
| `settings#AC-2` | `guard/settings_test.go` :: `TestLoadSettings_Defaults`, `TestLoadSettings_Values`, `TestLoadSettings_UnknownKeyNamesPath` | |
| (module wiring) | `guard/module_test.go` :: `TestModule_GraphValidates`, `TestModule_DecoratorAndObserverRegistered`, `TestModule_FetchGuardProvided`; `internal/research/module_test.go` :: `TestModule_IncludesGuard`; `internal/app/guard_test.go` :: `TestRun_GuardRejectsSecretQuery` | `app.Run` with a test provider and a temporary config file (no network) |

Manual criteria: none.

## Properties

- `outbound-secret-guard#AC-1`/`#AC-2`: For any query text that contains a string generated from a default rule (random prefix and suffix without secret-like tokens), `CheckQuery` SHALL reject it with the id of that rule, and the error text SHALL NOT contain the generated secret; for any query text built from words of a fixed alphabet that matches no rule, `CheckQuery` SHALL return nil.
- `outbound-code-fragment-guard#AC-1`/`#AC-2`: For any tracked file content C and any window W of C whose normalized length is at least `max_code_fragment`, the query consisting of W with arbitrary surrounding text SHALL be rejected with the path of a file containing W; for any window of normalized length below `max_code_fragment` that is not part of a longer verbatim window, the query SHALL pass.
- `carry-over#AC-1`/`class-routing-and-fallback#AC-4`: For any sequence of provider outcomes, the decorators SHALL run exactly once before each provider attempt, including the retry after a rate limit.
- `router-hooks#AC-2`: For any sequence of provider outcomes, the observer SHALL be called exactly once per attempt and `Called` SHALL be true exactly for the attempts whose decorators all accepted.
- `local-only-and-audit#AC-1`: For any set of providers whose base URLs resolve to at least one public address or that have no base URL, with `local_only` true and `local_providers` not set, `Route` SHALL call no provider.
- `local-default#AC-1`/`#AC-2`: For any IP address, the provider with that literal base-URL host SHALL be local if and only if the address is loopback, private or link-local.

## Security Surface

- Entry points: the query text, `library` and `version` fields of the five research tools and CLI commands (checked before any provider is called); the `url` of `research_fetch`; `.clodus/config.yaml` sections `security` and `research.guard` (patterns compiled from the allow-list); the repository file set read through `git ls-files` and file reads.
- Trust boundaries: the machine -> external providers and fetched hosts (the guard is the exit control); repository files (read-only, bounded) -> the index; configuration -> compiled regular expressions (Go RE2, linear time).
- Sinks: provider requests and fetch requests (blocked on a hit); `.clodus/audit.log` (provider id, hash, status, cost; no query text, no URL); error and failure texts returned to the client (`secret-detected:<rule-id>` and `code-fragment:<path>` only: never the matched text; the path is a tracked repository path); stderr log (no matched text); `git` subprocess (fixed argument vector `ls-files -z`, `Dir` fixed to the working directory, no shell, no user-supplied argument); memory of the index (bounded by the size limits).
- Review points for the verifiers: the scan must apply to every field that leaves the machine (`Text`, `Library`, `Version`, the fetch URL including userinfo, query string, fragment and percent-decoded forms); local-only must not be bypassable through the fetch path or through the retry; a rejected attempt must not reach the provider; normalization must not let a fragment slip through by trivial whitespace or case-preserving edits; the audit line must not carry content.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `go` | Bolt frontmatter override; `memory-bank/verification.yaml` default is `ts` |
| `stub_files` | 14 files listed under Scope | Declared in `bolt.md` before `aidlc-gate init`, as the gate reads them only at init |
| `thresholds.changed_line_coverage` | 0.8 (project default, unchanged) | Planned tests cover every error branch of the guard, the router hooks, the audit fields and the fetch guard |
| `max_rounds` | 3 (project default, unchanged) | none |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; none. Constraints from standards: `system-architecture.md`
(secret redaction with a gitleaks-style rule-based detector, provider policy with `local-only` and allow-list, audit log
without content), `tech-stack.md`, `coding-standards.md` (bilingual comments, interfaces declared in the consuming
package, errors wrapped with `%w`, boundaries log), `data-stack.md`.

Decisions made in this plan:

- **Detector**: the repository holds no secret detector yet, so the guard carries its own gitleaks-style rule set
  (`DefaultRules`) in `internal/research/guard`. A shared detector for other modules is a later extraction, not done here.
- **Reasons through the router**: the string reported in `Failure.Reason` is `secret-detected:<rule-id>`,
  `code-fragment:<path>`, `local-only`, `not-allowed` (colon-separated detail, like the existing `version-ignored:<id>`
  note). The method name `FailureReason() string` is fixed by the coordinator because `research-gateway-rate-limits`
  reuses it.
- **Observer contract is the single shared implementation** for the guard and rate-limits bolts; its API is documented in
  `vc-03-implementation-notes.md`. Observers run after every attempt including rejected ones (`Called=false`) so a later
  consumer can decide what it needs; the guard audit writes only attempts with `Called=true`.
- **Observer errors fail the call** (fail-closed audit, same rule as the service audit write). The external request has then
  already happened; the caller gets an error instead of a result.
- **Secret and fragment rules apply to all providers**, local ones included, because a self-hosted backend may forward
  queries to the network; local-only and the allow-list are provider rules. A local provider is exempt from the
  `local-only` rejection and from the external-call audit line only.
- **Local-only semantics (CP-A decision)**: local-only means "no direct calls to third-party public APIs". Self-hosted
  services are local by default when their base URL resolves to loopback, private-network or link-local addresses; a
  self-hosted provider pointing at a public host is not exempt; an explicit `security.local_providers` replaces the
  default. SearXNG itself still queries the internet; the gateway does not control that traffic. The allow-list still
  applies to local providers. `research_fetch` is rejected in local-only mode (it contacts arbitrary hosts), whatever the
  fetch target.
- **Base URL discovery**: no change to the provider port. Adapters expose the optional method `BaseURL() string`; the
  guard reads it from the enabled provider instances through the registry. Adapters of the keyless and self-hosted bolts
  implement it (follow-up for those bolts).
- **Audit granularity**: one line per external provider attempt (`research_<class>_search`, with provider and cost) in
  addition to the existing one line per tool call. The `research_fetch` call is already one audited external call; fetch
  has no provider id and no extra line. The argument hash covers class, provider id and the query fields.
- **Fetch in local-only mode**: rejected with `local-only` also for loopback or private targets (the fetcher already
  refuses private addresses, so there is nothing local to fetch).
- **Local-only without any enabled provider**: `ErrNoProvider` is returned as before (its text names the class, not
  `local-only`); no request is made. Residual: the text does not state `local-only` in this case. Recorded for CP-C.
- **Fragment index**: normalized text (whitespace collapsed to one space, case preserved), minimum fragment length
  `max_code_fragment`, built lazily from `git ls-files` content, refreshed by (path, size, mtime) change detection with
  reuse by content hash. Bounds: 1 MiB per file, 64 MiB total, binary files skipped.
- **Fetch redirects**: the fetch guard checks the URL given by the caller; hosts reached by redirects are not rescanned
  (the redirect target is chosen by the remote server, not by the client, so no repository secret travels there).
- Open follow-ups, not changed here: `f-2c9faa38a0cf` (`app.Run` builds the fx graph twice); a shared secret detector
  for indexing and memory modules.
