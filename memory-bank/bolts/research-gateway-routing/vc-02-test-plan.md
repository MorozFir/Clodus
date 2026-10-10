---
stage: test
bolt: research-gateway-routing
created: 2026-10-10T00:50:00Z
---

# Test Plan - research-gateway

## Summary

147 test functions in 22 test files (plus the shared harness `tools/harness_test.go`), all mapped to criteria, 5 of them property tests with fixed `math/rand` seeds
(no extra dependency), 7 end-to-end tests on the built binary, 0 manual criteria. Tests are written from the criteria of
`vc-01-plan.md` and the stories; every planned test of the "Planned Traceability" table is present, some under a refined name, and
further tests cover the error branches of the plan (resolver errors, duplicate ids, rate-limit retry, cancellation, bad URLs, HTTP status,
redirect limit, migrations, audit write failure, log failure, encode failure). All tests are hermetic: loopback `httptest` servers
only (positive fetch tests allow exactly one server address through `fetch.WithPolicy`, rejection tests use the default policy),
in-memory MCP transports, a pipe-backed stdio transport, temporary directories. All provider doubles live in `internal/research/testutil`
or in test files; no concrete provider is needed.

The 17 stub files compile and return zero values or `ErrNotImplemented`. Against the stubs every new test fails by assertion or by the
sentinel (no build error, panic or timeout); all pre-existing tests still pass. The tests were also run against a throwaway
reference implementation (kept outside the repository, not part of the bolt): all new tests passed there, `-race` clean, 95% statement
coverage of `internal/research/...` and `internal/mcp` from unit and in-process tests alone.

## Tests

- `cmd/clodus/research_e2e_test.go` - built binary: `serve --mcp` listing and calls, CLI rejections, usage errors (research-tools-mcp-and-cli#AC-1, AC-3, EC-2; page-fetch-and-fetch-log#AC-3) - 7 tests
- `internal/app/research_test.go` - `app.Run` with the research module: commands, registered test provider, no provider, usage, rejected fetch, fetch log row, `serve --mcp` listing (research-tools-mcp-and-cli#AC-1, AC-3; page-fetch-and-fetch-log#AC-2, AC-3) - 7 tests
- `internal/mcp/args_canonical_test.go` - duplicate and case-colliding keys rejected, handler gets the validated value (mcp-hardening#AC-3) - 3 tests
- `internal/mcp/encode_failure_test.go` - encode failure logged with tool name (mcp-hardening#AC-2) - 1 tests
- `internal/mcp/tool_error_test.go` - `ToolError` surfaced, other errors masked (mcp-hardening#AC-1) - 3 tests
- `internal/research/config/config_test.go` - defaults, overrides and unknown-key path of the `research` section (provider-port-and-registry#AC-4) - 3 tests
- `internal/research/fetch/extract_test.go` - main-content extraction, whitespace, content types, unsupported content (page-fetch-and-fetch-log#AC-1, AC-4) - 4 tests
- `internal/research/fetch/fetch_test.go` - fetch against httptest servers and transport doubles: content, redirects, SSRF rejections, proxy, PDF, truncation, gzip, network failures, cancellation (page-fetch-and-fetch-log#AC-1, AC-3, AC-4, EC-1) - 24 tests
- `internal/research/fetch/log_test.go` - fetch log rows per session, migration, failure branches (page-fetch-and-fetch-log#AC-2) - 7 tests
- `internal/research/fetch/policy_test.go` - `PublicOnly` address table (page-fetch-and-fetch-log#AC-3) - 2 tests
- `internal/research/fetch/property_test.go` - two properties: forbidden address ranges and truncation (page-fetch-and-fetch-log#AC-3, EC-1) - 2 tests
- `internal/research/module_test.go` - module graph, settings from the config file, unknown key, tools, commands, migration, credential bridge (provider-port-and-registry#AC-1, AC-3, AC-4; research-tools-mcp-and-cli#AC-1) - 6 tests
- `internal/research/provider/errors_test.go` - `RateLimitError` satisfies `errors.Is(err, ErrRateLimited)` (class-routing-and-fallback#AC-2) - 1 tests
- `internal/research/provider/registry_test.go` - registry listing, enabled set, reasons `no-credential` / `not-selected`, order, duplicates, fx module (provider-port-and-registry#AC-1..4) - 12 tests
- `internal/research/router/fx_test.go` - decorators registered through `AsDecorator` run in registration order although fx shuffles value groups (class-routing-and-fallback#AC-4) - 1 tests
- `internal/research/router/property_test.go` - two properties of the router (class-routing-and-fallback#AC-1, AC-2, AC-4) - 2 tests
- `internal/research/router/router_test.go` - routing, fallback reasons, timeout, rate-limit retry, cancellation, decorators, version note, test-only provider (class-routing-and-fallback#AC-1..4, EC-1; provider-port-and-registry#AC-2; research-tools-mcp-and-cli#AC-4) - 24 tests
- `internal/research/tools/audit_test.go` - one audit event per call, argument hash, no content, audit and log failure (research-tools-mcp-and-cli#EC-1, page-fetch-and-fetch-log#AC-2) - 5 tests
- `internal/research/tools/cancel_test.go` - cancellation: audit entry, fetch log row, stdin close through a stdio transport (research-tools-mcp-and-cli#EC-1) - 4 tests
- `internal/research/tools/commands_test.go` - CLI group, JSON equals MCP result, text output, exit codes (research-tools-mcp-and-cli#AC-1, AC-3) - 6 tests
- `internal/research/tools/harness_test.go` - shared harness (no tests)
- `internal/research/tools/property_test.go` - property: CLI JSON equals MCP result (research-tools-mcp-and-cli#AC-3) - 1 tests
- `internal/research/tools/tools_test.go` - MCP tool schemas, result envelope, validation, docs versions, all-failed errors, fetch tool, session ids (research-tools-mcp-and-cli#AC-1, AC-2, AC-4, EC-2; page-fetch-and-fetch-log#AC-1..4; class-routing-and-fallback#AC-3) - 22 tests
- `internal/research/fetch/testdata/{article,redirect-target,multibyte,large}.html`, `sample.pdf` - recorded fixtures (article with navigation, banner and footer noise; redirect target; Cyrillic, CJK and emoji text; 40-section page; minimal PDF)
- `internal/research/testutil/{fake,setup,fetch,state}.go` - provider double with recorded queries, credential resolver double, fixed clock, loopback allow-list and recording policies, transport doubles, state and audit helpers

## Stubs

- `go.mod`, `go.sum` - `github.com/go-shiori/go-readability v0.0.0-20251205110129-5db1dc9836f0` and `golang.org/x/net v0.58.0` as direct requirements, with the transitive modules (`go-shiori/dom`, `andybalholm/cascadia`, `araddon/dateparse`, `gogs/chardet`, `golang.org/x/text`); `go mod tidy -e` was used offline (the plain command fails on a test-only dependency of readability that is not in the module cache) and dropped nothing.
- `internal/mcp/tool_error.go` - `ToolError` and `NewToolError` (complete, 3 lines; `server.go` is not edited, so the mcp-hardening tests fail by assertion).
- `internal/research/module.go` - empty `fx.Module("research")`.
- `internal/research/config/config.go` - `Settings`, `FetchSettings`, `SectionName`; `Load` returns `ErrNotImplemented`; empty module.
- `internal/research/provider/{provider,errors,registry}.go` - port, value types, sentinels, `RateLimitError` (`Is` returns false), `Entry`, `Registry`, `RegistryParams`; `NewRegistry` and `NewStaticRegistry` return `ErrNotImplemented`; `List` and `Enabled` return nil; `AsProvider` returns an empty option; empty module.
- `internal/research/router/{router,decorator}.go` - types, reasons, `AllFailedError` (empty text, `Is` returns false), options (return nil), `New` and `NewFromParams` return an empty `Router`, `Route` returns `ErrNotImplemented`; `AsDecorator` returns an empty option; empty module.
- `internal/research/fetch/{fetch,policy,extract,log}.go` - `Page`, `Fetcher`, options, sentinels, `PublicOnly.Allow` returns false, `Extract` returns `ErrNotImplemented` (blank imports of readability and `x/net/html` pin the modules), `Log` with `Record` and `Entries` returning `ErrNotImplemented`, `Migration()` named `research_fetch` over an empty `embed.FS` (the implementer adds `migrations/*.sql` and the embed directive).
- `internal/research/tools/{service,tools,commands}.go` - input and output types with JSON tags, `Service` with options, `Search` and `Fetch` returning `ErrNotImplemented`, `NewTools` returning nil, `NewCommand` returning a bare `research` command, empty module.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "provider-port-and-registry#AC-1":
    tests:
      - "internal/research/provider/registry_test.go::TestRegistry_ListsRegisteredProviderWithDescriptor"
      - "internal/research/provider/registry_test.go::TestRegistry_ListViaFxModule"
      - "internal/research/provider/registry_test.go::TestRegistry_NewRegistryBuildsFromParams"
      - "internal/research/module_test.go::TestModule_RegistersProvidersToolsCommandsAndMigration"
      - "internal/research/module_test.go::TestModule_GraphValidates"
  "provider-port-and-registry#AC-2":
    tests:
      - "internal/research/router/router_test.go::TestRouter_ServesWithProviderRegisteredOnlyInTest"
      - "internal/app/research_test.go::TestRun_ResearchWebSearchJSONWithRegisteredProvider"
  "provider-port-and-registry#AC-3":
    tests:
      - "internal/research/provider/registry_test.go::TestRegistry_DisablesKeyedProviderWithoutCredential"
      - "internal/research/provider/registry_test.go::TestRegistry_KeyedProviderWithCredentialEnabled"
      - "internal/research/provider/registry_policy_test.go::TestRegistry_CredentialErrorDisablesProviderAndStartupContinues"
      - "internal/research/provider/registry_policy_test.go::TestRegistry_NewRegistryDisablesProviderOnCredentialError"
      - "internal/research/provider/registry_policy_test.go::TestRegistry_MissingSecretIsNotAWarning"
      - "internal/research/provider/registry_test.go::TestRegistry_KeylessProviderDoesNotTouchResolver"
      - "internal/research/provider/registry_test.go::TestRegistry_ResolverErrorOtherThanNotFoundDisablesProvider"
      - "internal/research/provider/registry_test.go::TestRegistry_NotFoundWrappedDeepStillMeansNoCredential"
      - "internal/research/module_test.go::TestModule_CredentialsResolveThroughTheSecretsModule"
  "provider-port-and-registry#AC-4":
    tests:
      - "internal/research/provider/registry_test.go::TestRegistry_DisablesProviderNotInConfig"
      - "internal/research/provider/registry_test.go::TestRegistry_EnabledOrderFollowsConfigOrder"
      - "internal/research/provider/registry_test.go::TestRegistry_DuplicateIDFails"
      - "internal/research/provider/registry_test.go::TestRegistry_ConfiguredButUnregisteredProviderIsIgnored"
      - "internal/research/config/config_test.go::TestLoad_DefaultsAndOverrides"
      - "internal/research/config/config_test.go::TestLoad_NilConfigGivesDefaults"
      - "internal/research/config/config_test.go::TestLoad_UnknownKeyNamesPath"
      - "internal/research/module_test.go::TestModule_SettingsFromConfigFile"
      - "internal/research/module_test.go::TestModule_UnknownConfigKeyRejected"
  "class-routing-and-fallback#AC-1":
    tests:
      - "internal/research/router/router_test.go::TestRoute_FirstEnabledProviderServes"
      - "internal/research/router/router_test.go::TestRoute_ItemsCarryProviderIDAndRetrievalTime"
      - "internal/research/router/router_test.go::TestRoute_DefaultClockStampsItems"
      - "internal/research/router/router_test.go::TestRoute_CostIsPerCallPriceOfServingProvider"
      - "internal/research/router/property_test.go::TestRoute_PropertyFirstSuccessServesAndFailuresPrecedeIt"
  "class-routing-and-fallback#AC-2":
    tests:
      - "internal/research/router/router_test.go::TestRoute_FallsBackOnProviderFailure"
      - "internal/research/router/router_test.go::TestRoute_FallsBackOnTimeout"
      - "internal/research/router/router_test.go::TestRoute_RateLimitedRetriesOnceThenFallsBack"
      - "internal/research/router/router_test.go::TestRoute_RateLimitedRecoversAfterRetry"
      - "internal/research/router/router_test.go::TestRoute_DefaultSleepWaitsForRetryAfter"
      - "internal/research/router/router_test.go::TestRoute_DefaultSleepEndsWithParentContext"
      - "internal/research/router/router_test.go::TestRoute_CancelledDuringRetryWaitStopsWithoutFallback"
      - "internal/research/router/router_test.go::TestRoute_ParentCancellationStopsWithoutFallback"
      - "internal/research/router/router_test.go::TestRoute_AlreadyCancelledContextCallsNoProvider"
      - "internal/research/provider/errors_test.go::TestRateLimitError_SatisfiesErrRateLimited"
      - "internal/research/router/property_test.go::TestRoute_PropertyFirstSuccessServesAndFailuresPrecedeIt"
  "class-routing-and-fallback#AC-3":
    tests:
      - "internal/research/router/router_test.go::TestRoute_AllFailedListsEachProviderAndReason"
      - "internal/research/router/router_test.go::TestRoute_NoProviderForClass"
      - "internal/research/router/router_test.go::TestRoute_NoProviderWhenNothingIsSelected"
      - "internal/research/router/router_test.go::TestRoute_RejectionOfEveryProviderIsAllFailed"
      - "internal/research/tools/tools_test.go::TestTool_AllFailedReturnsIsErrorWithProviderList"
      - "internal/research/tools/tools_test.go::TestTool_NoProviderForClassNamesTheClass"
      - "internal/research/tools/tools_test.go::TestTool_AllFailedErrorIsNotLoggedAsInternalFailure"
      - "internal/research/tools/tools_test.go::TestService_SearchRoutingFailureIsAToolError"
      - "internal/mcp/tool_error_test.go::TestServer_ToolErrorIsSurfacedWithIsError"
  "class-routing-and-fallback#AC-4":
    tests:
      - "internal/research/router/router_test.go::TestRoute_DecoratorsRunInRegistrationOrderBeforeEachAttempt"
      - "internal/research/router/router_test.go::TestRoute_DecoratorRejectionFallsBack"
      - "internal/research/router/fx_test.go::TestRouter_DecoratorsFromFxGroupKeepRegistrationOrder"
      - "internal/research/router/property_test.go::TestRoute_PropertyDecoratorsRunOncePerAttemptInOrder"
  "class-routing-and-fallback#EC-1":
    tests:
      - "internal/research/router/router_test.go::TestRoute_ProviderContextCancelledOnTimeout"
      - "internal/research/router/router_test.go::TestRoute_FallsBackOnTimeout"
      - "internal/research/router/router_test.go::TestRoute_TimeoutComesFromSettings"
  "research-tools-mcp-and-cli#AC-1":
    tests:
      - "internal/research/tools/tools_test.go::TestTools_ListedWithStrictSchemas"
      - "internal/research/tools/tools_test.go::TestTools_AvailableInReadOnlyMode"
      - "internal/research/tools/commands_test.go::TestCLI_CommandGroupAndSubcommands"
      - "internal/research/module_test.go::TestModule_CLIGroupIsResearch"
      - "internal/app/research_test.go::TestRun_ResearchCommandsRegistered"
      - "internal/app/research_test.go::TestRun_ServeMCPListsResearchTools"
      - "cmd/clodus/research_e2e_test.go::TestE2E_ServeMCPListsResearchTools"
      - "cmd/clodus/research_e2e_test.go::TestE2E_ResearchHelpListsSubcommands"
  "research-tools-mcp-and-cli#AC-2":
    tests:
      - "internal/research/tools/tools_test.go::TestSearch_ItemFieldsAndResultEnvelope"
      - "internal/research/tools/tools_test.go::TestSearch_FailuresIsAnEmptyArrayWhenNothingFailed"
      - "internal/research/tools/tools_test.go::TestSearch_EachToolRoutesItsClass"
      - "internal/research/tools/tools_test.go::TestSearch_RejectsUnknownArgumentAndOutOfRangeLimit"
      - "internal/research/tools/tools_test.go::TestSearch_OutputValidatesAgainstOutputSchema"
  "research-tools-mcp-and-cli#AC-3":
    tests:
      - "internal/research/tools/commands_test.go::TestCLI_JSONEqualsMCPResult"
      - "internal/research/tools/commands_test.go::TestCLI_PassesFlagsToProviders"
      - "internal/research/tools/commands_test.go::TestCLI_TextOutput"
      - "internal/research/tools/commands_test.go::TestCLI_ErrorGoesToStderrWithExitCode1"
      - "internal/research/tools/commands_test.go::TestCLI_UsageErrorsExitWithCode2"
      - "internal/research/tools/property_test.go::TestCLI_PropertyJSONEqualsMCPResultForAnyQueryAndOutcome"
      - "internal/app/research_test.go::TestRun_ResearchWebSearchJSONWithRegisteredProvider"
      - "internal/app/research_test.go::TestRun_ResearchNoProviderConfigured"
      - "internal/app/research_test.go::TestRun_ResearchUsageErrorExitsWithUsageCode"
      - "internal/app/research_test.go::TestRun_ResearchFetchRejectsPrivateAddress"
      - "cmd/clodus/research_e2e_test.go::TestE2E_ResearchSearchWithoutProviderFails"
      - "cmd/clodus/research_e2e_test.go::TestE2E_ResearchUsageErrors"
      - "cmd/clodus/research_e2e_test.go::TestE2E_ResearchFetchRejectsPrivateAddress"
  "research-tools-mcp-and-cli#AC-4":
    tests:
      - "internal/research/tools/tools_test.go::TestDocs_VersionPassedToVersionAwareProvider"
      - "internal/research/tools/tools_test.go::TestDocs_VersionIgnoredWithNote"
      - "internal/research/tools/tools_test.go::TestService_SearchPassesLimitLibraryAndVersion"
      - "internal/research/router/router_test.go::TestRoute_VersionIsIgnoredWithNoteByProviderWithoutSupport"
      - "internal/research/router/router_test.go::TestRoute_VersionNoteNamesTheServingProviderOnly"
  "research-tools-mcp-and-cli#EC-1":
    tests:
      - "internal/research/tools/cancel_test.go::TestSearch_CancelledCallStillWritesAuditEntry"
      - "internal/research/tools/cancel_test.go::TestFetch_CancelledAfterBodyReadStillStoresLogRow"
      - "internal/research/tools/cancel_test.go::TestFetch_CancelledMidTransferStoresNoRow"
      - "internal/research/tools/cancel_test.go::TestTools_StdinCloseCancelsInFlightCall"
      - "internal/research/tools/audit_test.go::TestService_EveryCallWritesOneAuditEvent"
      - "internal/research/tools/audit_test.go::TestService_SameInputGivesSameArgsHash"
      - "internal/research/tools/audit_test.go::TestTool_HandlerCallWritesAuditEventUnderToolName"
      - "internal/research/tools/audit_test.go::TestService_AuditWriteFailureIsAnError"
      - "internal/research/fetch/fetch_test.go::TestFetch_CancelledAfterBodyReadReportsCompletePage"
      - "internal/research/fetch/fetch_test.go::TestFetch_CancelledMidTransferReturnsContextError"
  "research-tools-mcp-and-cli#EC-2":
    tests:
      - "internal/research/tools/tools_test.go::TestTool_AllFailedMessageHasNoPathsOrStack"
      - "cmd/clodus/research_e2e_test.go::TestE2E_ResearchSearchOverMCPWithoutProviderNamesTheClass"
      - "internal/research/router/router_test.go::TestRoute_AllFailedListsEachProviderAndReason"
  "page-fetch-and-fetch-log#AC-1":
    tests:
      - "internal/research/fetch/fetch_test.go::TestFetch_HTMLReturnsMainContentTitleFinalURLHashAndFlag"
      - "internal/research/fetch/fetch_test.go::TestFetch_HTMLWithMultibyteText"
      - "internal/research/fetch/fetch_test.go::TestFetch_FollowsRedirectsAndReportsFinalURL"
      - "internal/research/fetch/fetch_test.go::TestFetch_PlainText"
      - "internal/research/fetch/fetch_test.go::TestFetch_SendsGetRequest"
      - "internal/research/fetch/fetch_test.go::TestFetch_HTTPErrorStatus"
      - "internal/research/fetch/fetch_test.go::TestFetch_NetworkFailures"
      - "internal/research/fetch/extract_test.go::TestExtract_PrefersArticleOverNavigation"
      - "internal/research/fetch/extract_test.go::TestExtract_NormalizesWhitespace"
      - "internal/research/fetch/extract_test.go::TestExtract_ContentTypes"
      - "internal/research/tools/tools_test.go::TestFetchTool_ReturnsPageFields"
      - "internal/research/tools/tools_test.go::TestFetchTool_InvalidArgumentsAreRejected"
  "page-fetch-and-fetch-log#AC-2":
    tests:
      - "internal/research/fetch/log_test.go::TestLog_RecordsEntryPerSession"
      - "internal/research/fetch/log_test.go::TestLog_RecordsEveryFetchOfTheSameURL"
      - "internal/research/fetch/log_test.go::TestLog_StoresValuesVerbatimUsingParameters"
      - "internal/research/fetch/log_test.go::TestLog_MigrationAppliedOnOpen"
      - "internal/research/fetch/log_test.go::TestLog_NewLogFromStoreUsesTheStoreDatabase"
      - "internal/research/fetch/log_test.go::TestLog_FailsWhenDatabaseIsClosed"
      - "internal/research/fetch/log_test.go::TestLog_RecordWithCancelledContextFails"
      - "internal/research/tools/tools_test.go::TestFetchTool_WritesFetchLogRow"
      - "internal/research/tools/tools_test.go::TestService_SessionIDDefaultsOncePerServiceAndCanBeOverridden"
      - "internal/research/tools/audit_test.go::TestService_FetchLogFailureIsAnError"
      - "internal/app/research_test.go::TestRun_ResearchFetchStoresLogRowInStateDatabase"
  "page-fetch-and-fetch-log#AC-3":
    tests:
      - "internal/research/fetch/fetch_test.go::TestFetch_RejectsNonHTTPSchemes"
      - "internal/research/fetch/fetch_test.go::TestFetch_RejectsPrivateAddresses"
      - "internal/research/fetch/fetch_test.go::TestFetch_DefaultPolicyDoesNotReachLoopbackServer"
      - "internal/research/fetch/fetch_test.go::TestFetch_RejectsRedirectToPrivateAddress"
      - "internal/research/fetch/fetch_test.go::TestFetch_RejectsRedirectToNonHTTPScheme"
      - "internal/research/fetch/fetch_test.go::TestFetch_RedirectLimit"
      - "internal/research/fetch/fetch_test.go::TestFetch_IgnoresProxyEnvironment"
      - "internal/research/fetch/fetch_test.go::TestFetch_TransportDoubleServesRedirectsUnderSchemeCheck"
      - "internal/research/fetch/policy_test.go::TestPublicOnly_Table"
      - "internal/research/fetch/policy_test.go::TestPublicOnly_ImplementsPolicy"
      - "internal/research/fetch/property_test.go::TestPublicOnly_PropertyForbiddenRangesAreRejected"
      - "internal/research/tools/tools_test.go::TestFetchTool_RejectedURLsNameReasonCode"
      - "internal/research/tools/tools_test.go::TestService_FetchRejectionIsAToolErrorWithReasonCode"
      - "internal/app/research_test.go::TestRun_ResearchFetchRejectsPrivateAddress"
      - "cmd/clodus/research_e2e_test.go::TestE2E_ResearchFetchOverMCPRejectsPrivateAddress"
      - "cmd/clodus/research_e2e_test.go::TestE2E_ResearchFetchRejectsPrivateAddress"
  "page-fetch-and-fetch-log#AC-4":
    tests:
      - "internal/research/fetch/fetch_test.go::TestFetch_PDFIsUnsupportedContentWithType"
      - "internal/research/fetch/fetch_test.go::TestFetch_BinaryContentTypeUnsupported"
      - "internal/research/fetch/extract_test.go::TestExtract_UnsupportedContentCarriesContentType"
      - "internal/research/tools/tools_test.go::TestFetchTool_UnsupportedContentStillLogged"
  "page-fetch-and-fetch-log#EC-1":
    tests:
      - "internal/research/fetch/fetch_test.go::TestFetch_TruncatesAtLimitAndSetsFlag"
      - "internal/research/fetch/fetch_test.go::TestFetch_TruncatesLargeHTML"
      - "internal/research/fetch/fetch_test.go::TestFetch_TruncationKeepsUTF8"
      - "internal/research/fetch/fetch_test.go::TestFetch_LimitAppliesToDecodedGzipBody"
      - "internal/research/fetch/fetch_test.go::TestFetch_StopsReadingAnEndlessBody"
      - "internal/research/fetch/property_test.go::TestFetch_PropertyTruncatedIffBodyLongerThanLimit"
  "mcp-hardening#AC-1":
    tests:
      - "internal/mcp/tool_error_test.go::TestServer_ToolErrorIsSurfacedWithIsError"
      - "internal/mcp/tool_error_test.go::TestServer_WrappedToolErrorIsSurfaced"
      - "internal/mcp/tool_error_test.go::TestServer_OtherErrorsStayMasked"
  "mcp-hardening#AC-2":
    tests:
      - "internal/mcp/encode_failure_test.go::TestServer_EncodeFailureIsLogged"
  "mcp-hardening#AC-3":
    tests:
      - "internal/mcp/args_canonical_test.go::TestServer_DuplicateKeysRejected"
      - "internal/mcp/args_canonical_test.go::TestServer_CaseCollidingKeysRejected"
      - "internal/mcp/args_canonical_test.go::TestServer_HandlerReceivesValidatedValue"
properties:
  - { ref: "page-fetch-and-fetch-log#EC-1", test: "internal/research/fetch/truncation_utf8_test.go::TestFetch_PropertyArbitraryBytesTruncationAndTextBound" }
  - { ref: "class-routing-and-fallback#AC-2", test: "internal/research/router/property_test.go::TestRoute_PropertyFirstSuccessServesAndFailuresPrecedeIt" }
  - { ref: "class-routing-and-fallback#AC-4", test: "internal/research/router/property_test.go::TestRoute_PropertyDecoratorsRunOncePerAttemptInOrder" }
  - { ref: "page-fetch-and-fetch-log#AC-3", test: "internal/research/fetch/property_test.go::TestPublicOnly_PropertyForbiddenRangesAreRejected" }
  - { ref: "page-fetch-and-fetch-log#EC-1", test: "internal/research/fetch/property_test.go::TestFetch_PropertyTruncatedIffBodyLongerThanLimit" }
  - { ref: "research-tools-mcp-and-cli#AC-3", test: "internal/research/tools/property_test.go::TestCLI_PropertyJSONEqualsMCPResultForAnyQueryAndOutcome" }
extensions:
  "f-a47c6e02065a": { tests: ["internal/research/tools/cli_schema_parity_test.go::TestCLI_EmptyQueryIsRejectedLikeMCP", "internal/research/tools/cli_schema_parity_test.go::TestCLI_EmptySessionIsRejectedLikeMCP"], epoch: 3 }
  "f-247953dbe526": { tests: ["internal/research/tools/cli_schema_parity_test.go::TestCLI_EmptyQueryIsRejectedLikeMCP", "internal/research/tools/cli_schema_parity_test.go::TestCLI_EmptySessionIsRejectedLikeMCP"], epoch: 3 }
  "f-b9347ebf4fee": { tests: ["internal/mcp/args_fold_test.go::TestServer_UnicodeFoldCollidingKeysRejected", "internal/mcp/args_fold_test.go::TestServer_HandlerNeverSeesUnvalidatedValueUnderUnicodeFold"], epoch: 3 }
  "f-e4ea6f2ca9ee": { tests: ["internal/mcp/args_fold_test.go::TestServer_UnicodeFoldCollidingKeysRejected", "internal/mcp/args_fold_test.go::TestServer_HandlerNeverSeesUnvalidatedValueUnderUnicodeFold"], epoch: 3 }
  "f-e50b0172cf78": { tests: ["internal/research/tools/limit_literal_test.go::TestSearch_WholeNumberLimitLiteralIsConsistent"], epoch: 3 }
  "f-655c727f0c55": { tests: ["internal/research/fetch/truncation_utf8_test.go::TestFetch_InvalidUTF8BodyWithinLimitIsNotTruncated", "internal/research/fetch/truncation_utf8_test.go::TestFetch_PropertyArbitraryBytesTruncationAndTextBound"], epoch: 3 }
  "f-93b26e259947": { tests: ["internal/research/router/limit_test.go::TestRoute_CapsItemsAtQueryLimit"], epoch: 3 }
  "f-f4de663a8fa2": { tests: ["internal/research/router/nil_decorator_test.go::TestAsDecorator_NilDecoratorIsSkippedOrRejected"], epoch: 3 }
  "f-60f1cb7c04e3": { tests: ["internal/research/provider/registry_policy_test.go::TestRegistry_UnknownOrderClassIsRejected"], epoch: 3 }
  "f-173e052f6478": { tests: ["internal/research/provider/registry_policy_test.go::TestRegistry_CredentialErrorDisablesProviderAndStartupContinues", "internal/research/provider/registry_policy_test.go::TestRegistry_NewRegistryDisablesProviderOnCredentialError", "internal/research/provider/registry_policy_test.go::TestRegistry_MissingSecretIsNotAWarning"], epoch: 3 }
  "f-a1245683673b": { tests: ["internal/research/fetch/legacy_charset_test.go::TestFetch_LegacyCharsetIsDecodedBeforeExtraction", "internal/research/fetch/legacy_charset_test.go::TestFetch_UTF8PageWithInvalidBytesKeepsValidText", "internal/research/fetch/legacy_charset_test.go::TestFetch_DecodedGrowthWithinLimitIsNotTruncated", "internal/research/tools/legacy_charset_log_test.go::TestFetch_LegacyCharsetTextIsDecodedInResultAndLog"], epoch: 5 }
  "f-f808a0cba721": { tests: ["internal/research/tools/terminal_escape_test.go::TestCLI_FetchTextOutputNeutralizesControlCharactersFromText", "internal/research/tools/terminal_escape_test.go::TestCLI_FetchTextOutputNeutralizesControlCharactersFromTitle", "internal/research/tools/terminal_escape_test.go::TestCLI_SearchTextOutputNeutralizesControlCharacters"], epoch: 5 }
```

## Properties

- `class-routing-and-fallback#AC-1`, `#AC-2`: for any ordered provider list with arbitrary outcomes (success, error, timeout, rate-limited, quota-exhausted, empty), `served_by` is the first provider that succeeds with items, `failures` are exactly the providers before it with their reasons, providers after it are not called, and when none succeeds the error lists every provider once - `internal/research/router/property_test.go::TestRoute_PropertyFirstSuccessServesAndFailuresPrecedeIt`; generator: 60 lists of 1..6 providers, seed 20261010
- `class-routing-and-fallback#AC-4`: for 0..5 decorators and 1..4 providers every decorator runs exactly once per provider attempt, in registration order, before that attempt's `Search` - `internal/research/router/property_test.go::TestRoute_PropertyDecoratorsRunOncePerAttemptInOrder`; generator: 60 combinations, seed 20261011
- `page-fetch-and-fetch-log#AC-3`: every address of a loopback, private, link-local, multicast, CGNAT, benchmark, documentation or metadata range, in IPv4 and IPv4-mapped form, is rejected by `PublicOnly` and addresses of known public blocks are allowed - `internal/research/fetch/property_test.go::TestPublicOnly_PropertyForbiddenRangesAreRejected`; generator: 40 random hosts per range, seed 20261012
- `page-fetch-and-fetch-log#EC-1`: for any body and limit L >= 1 `Truncated` is set iff the body is longer than L and the text is never longer than L bytes (and equals the body prefix) - `internal/research/fetch/property_test.go::TestFetch_PropertyTruncatedIffBodyLongerThanLimit`; generator: 80 lowercase bodies of 0..299 bytes, limits 1..320, seed 20261013
- `research-tools-mcp-and-cli#AC-3`: for any query and any provider outcome the JSON printed by the CLI equals the JSON of the MCP result; when all providers fail the CLI error carries the text of the MCP error result - `internal/research/tools/property_test.go::TestCLI_PropertyJSONEqualsMCPResultForAnyQueryAndOutcome`; generator: 40 queries of 1..40 runes from an alphabet with quotes, backslash, markup characters, an accented letter, a CJK character and an emoji, all four classes, three outcome modes, seed 20261014

## Manual Criteria

None. Every criterion is automated; `research-tools-mcp-and-cli#EC-1` (stdin close) is driven through a pipe-backed stdio transport in-process and the clean exit on stdin close is already covered by the pre-existing end-to-end test.

## Extensions

Round 1, lock epoch 3 (new test files only; existing tests unchanged):

- `f-a47c6e02065a`, `f-247953dbe526` (epoch 3): CLI accepts an empty query and an empty --session that the MCP schema rejects - `internal/research/tools/cli_schema_parity_test.go::TestCLI_EmptyQueryIsRejectedLikeMCP`, `internal/research/tools/cli_schema_parity_test.go::TestCLI_EmptySessionIsRejectedLikeMCP`
- `f-b9347ebf4fee`, `f-e4ea6f2ca9ee` (epoch 3): checkKeys misses keys that collide under Unicode simple case folding - `internal/mcp/args_fold_test.go::TestServer_UnicodeFoldCollidingKeysRejected`, `internal/mcp/args_fold_test.go::TestServer_HandlerNeverSeesUnvalidatedValueUnderUnicodeFold`
- `f-e50b0172cf78` (epoch 3): whole-number float limit ends as an internal error - `internal/research/tools/limit_literal_test.go::TestSearch_WholeNumberLimitLiteralIsConsistent`
- `f-655c727f0c55` (epoch 3): invalid UTF-8 expansion sets Truncated for a body within the limit - `internal/research/fetch/truncation_utf8_test.go::TestFetch_InvalidUTF8BodyWithinLimitIsNotTruncated`, `internal/research/fetch/truncation_utf8_test.go::TestFetch_PropertyArbitraryBytesTruncationAndTextBound`
- `f-93b26e259947` (epoch 3): Route does not apply Query.Limit - `internal/research/router/limit_test.go::TestRoute_CapsItemsAtQueryLimit`
- `f-f4de663a8fa2` (epoch 3): nil Decorator panics at the first attempt - `internal/research/router/nil_decorator_test.go::TestAsDecorator_NilDecoratorIsSkippedOrRejected`
- `f-60f1cb7c04e3` (epoch 3): unknown research.order class key is ignored - `internal/research/provider/registry_policy_test.go::TestRegistry_UnknownOrderClassIsRejected`
- `f-173e052f6478` (epoch 3, human decision: credential errors disable the provider as credential-error and log a warning) - `internal/research/provider/registry_policy_test.go::TestRegistry_CredentialErrorDisablesProviderAndStartupContinues`, `internal/research/provider/registry_policy_test.go::TestRegistry_NewRegistryDisablesProviderOnCredentialError`, `internal/research/provider/registry_policy_test.go::TestRegistry_MissingSecretIsNotAWarning`; supersedes the locked `internal/research/provider/registry_test.go::TestRegistry_ResolverErrorOtherThanNotFoundDisablesProvider`

Round 2, lock epoch 5 (new test files only; existing tests unchanged):

- `f-a1245683673b` (epoch 5, human decision: decode legacy charsets by Content-Type charset, meta charset and byte order mark before extraction; invalid UTF-8 is removed only after decoding): HTML and plain text in windows-1251, ISO-8859-1, Shift_JIS and UTF-16 lose their letters - `internal/research/fetch/legacy_charset_test.go::TestFetch_LegacyCharsetIsDecodedBeforeExtraction`, `internal/research/fetch/legacy_charset_test.go::TestFetch_UTF8PageWithInvalidBytesKeepsValidText`, `internal/research/fetch/legacy_charset_test.go::TestFetch_DecodedGrowthWithinLimitIsNotTruncated`, `internal/research/tools/legacy_charset_log_test.go::TestFetch_LegacyCharsetTextIsDecodedInResultAndLog`
- `f-f808a0cba721` (epoch 5): the human-readable output of fetch and of the search commands prints control characters from remote strings; `--json` and the stored text stay unchanged - `internal/research/tools/terminal_escape_test.go::TestCLI_FetchTextOutputNeutralizesControlCharactersFromText`, `internal/research/tools/terminal_escape_test.go::TestCLI_FetchTextOutputNeutralizesControlCharactersFromTitle`, `internal/research/tools/terminal_escape_test.go::TestCLI_SearchTextOutputNeutralizesControlCharacters`

## Interface notes

Deviations from and additions to the plan, fixed by the stubs. The stubs and these notes are the contract the tests were written against.

1. Import cycle: `rconfig.Settings.Order` is `map[string][]string` keyed by the class name ("web", "docs", "code", "paper"), not `map[provider.Class][]string`, because `provider` imports `config` (registry params) and `config` cannot import `provider`.
2. Migration module name is `research_fetch`, not `research-fetch`: `state` accepts `^[a-z][a-z0-9_]*$` only and rejects a hyphen with `ErrInvalidModule`. The table is `fetch_log`; the implementer adds `internal/research/fetch/migrations/*.sql` and the embed directive (goose expects the files at the root of the FS, so `fs.Sub` is needed).
3. Added to the stubs: `provider.ErrDuplicateID`; `router.WithTimeout(time.Duration)` (overrides `TimeoutSeconds`, lets tests avoid second-long waits; one test still uses `TimeoutSeconds: 1`); `fetch.StatusOK`, `fetch.StatusUnsupportedContent`, `fetch.NewFetcher(rconfig.Settings)` and `fetch.NewLogFromStore(*state.Store)` as fx constructors; `tools.NewTools(*Service) []mcp.Tool` (all five tools, in this order: web, docs, code, paper, fetch) and `tools.NewCommand(*Service) cli.Command`; `testutil` helpers.
4. `AllFailedError` is returned as `*AllFailedError` (tests use `errors.As` with a pointer) and `errors.Is(err, ErrAllFailed)` holds; `Error()` is `all providers failed: <id>: <reason>; <id>: <reason>` in routing order and contains no provider error text. `ErrNoProvider` is wrapped so that the message is exactly `no provider for class <class>`. `*RateLimitError` (pointer) is what adapters return; the router must handle it through `errors.As`, also when wrapped.
5. Retry: a rate-limited attempt is retried once on the same provider after the injected sleep (`RetryAfter` capped at 5 s; a plain `ErrRateLimited` is also retried once, the sleep duration for it is not asserted). Whether a retry counts as a new "provider attempt" for decorators is not specified and not tested (the decorator tests use no rate-limited outcome).
6. Timeouts are recognised both from the attempt context (deadline exceeded) and from provider errors that wrap `context.DeadlineExceeded`, including an error of another kind returned after the attempt deadline passed. Parent cancellation (also an already cancelled context) returns `ctx.Err()` at once and no provider is called afterwards. A parent deadline is not covered beyond `TestRoute_DefaultSleepEndsWithParentContext`.
7. Decorator order through fx: dig deliberately shuffles the members of a value group (seen in a reference run: the group order was random in every run), so `TestRouter_DecoratorsFromFxGroupKeepRegistrationOrder` cannot pass with a plain group of `Decorator` values. `AsDecorator` has to record the order of its calls (for example a sequence number taken when `AsDecorator` is evaluated, carried by a wrapper type in the group) and `NewFromParams` has to sort by it. The tests do not construct `router.Params` and do not depend on its field types (the `Decorators` field of the stub is only a placeholder).
8. Rejected attempt: a decorator error gives failure reason `rejected`, the next provider is tried, the provider is not called, the decorator error text is not in the result. Only one decorator rejects in the tests, so whether later decorators still run after a rejection is not specified.
9. Registry: selection ("not-selected") is decided before the credential is looked up, so the resolver is not called for an unselected provider and for a keyless provider; `secrets.ErrNotFound` anywhere in the error chain means `no-credential`; any other resolver error (including a cancelled context) disables the provider as `credential-error`, writes a warning through the registry logger and does not fail construction (amended by the decision on f-173e052f6478, epoch 3). `Enabled(class)` uses exactly `order[class]` when the key exists (providers not listed there are excluded even if enabled), otherwise the order of `research.providers`; entries that are disabled, unregistered or do not support the class are skipped. `NewRegistry` has no context parameter, so the implementer uses a background context (a bounded one is advisable because the keychain can block).
10. Fetch: every URL that is not an http(s) URL with a host fails with `ErrScheme` (file, ftp, gopher, javascript, data, empty host, missing scheme, unparsable text, empty string); the plan lists "empty host" among the scheme cases and defines no further reason code. The address policy is evaluated for the dialled address of every hop; the tests use IP literals only and never resolve a name. Redirect limit semantics: with `MaxRedirects = N` a chain of exactly N redirects is followed, N+1 fails with `ErrTooManyRedirects`, and an endless loop issues at most N+1 requests. Proxy variables are ignored: `TestMain` of the fetch tests sets `HTTP_PROXY`, `HTTPS_PROXY` and `ALL_PROXY` to an unused address, and the test checks which address the policy is asked about (Go never proxies loopback, so loopback servers cannot prove it). `ErrHTTPStatus` wraps the numeric code in the message and no page is returned for a non-2xx answer.
11. `Page`: `Status` is `ok` or `unsupported-content`; for `unsupported-content` `ContentType` equals the media type without parameters (`application/pdf`), `Text` is empty and the error is nil; for pages `ContentType` contains the media type. `Text` is whitespace-normalized for HTML (trimmed, no runs of spaces, no tabs, no blank-line runs) and returned as is for `text/plain`; `ContentHash` is the hex SHA-256 of `Text`; truncation cuts the decoded body to at most `MaxBytes` on a rune boundary (the text never exceeds `MaxBytes` bytes) and sets `Truncated`; reading stops at the limit. `Complete` is true when the whole body was read before a cancellation; after a cancellation that follows a completely read body `Fetch` returns the page with `Complete == true` and either no error or an error wrapping `context.Canceled`; after a cancellation in the middle of the body it returns an error wrapping `context.Canceled` and `Complete == false`. A fetch timeout (`FetchSettings.TimeoutSeconds`) surfaces as an error wrapping `context.DeadlineExceeded`.
12. Tools: JSON names follow the plan (`served_by`, `failures`, `estimated_cost{amount,currency}`, `items[{url,title,snippet,provider,retrieved_at}]`, `notes`; fetch: `url`, `final_url`, `title`, `text`, `content_hash`, `content_type`, `status`, `truncated`, `session_id`, `fetched_at`). Timestamps are `time.Time` (RFC 3339 in JSON). `failures` and `items` are empty arrays, never null, so the output schema validates; `notes` may be omitted when empty. Input schemas: `additionalProperties: false`, `query` (search) or `url` (fetch) required, `limit` integer 1..50, `library` and `version` only for the docs tool, `session_id` for fetch. The output schemas must list all fields (the tests validate real outputs against them). Search tools and the fetch tool have `Write: false` and stay listed with `--read-only`.
13. Error texts (`*mcp.ToolError`, exact): `all providers failed: a: error; b: empty`, `no provider for class paper`; a rejected fetch contains the reason code `scheme`, `private-address`, `redirects` or `http-status` and nothing else is asserted about the rest of the text. Other failures (audit write failure, fetch log failure, provider-independent internal errors) are not `ToolError` and stay masked.
14. Audit: one event per call with `Tool` = `research_<class>_search` or `research_fetch`, status `ok`, `error` or `cancelled` (`cancelled` when the request context ended), written on a context detached from the request. The tests do not require `ArgsHash` to equal `audit.HashArgs` of the raw MCP bytes (the service cannot see them when the CLI calls it): they require a 64-hex digest that is stable for equal input, differs for different input, and that no query text, URL or content reaches the audit file. Decisions to confirm at CP-B: a failed audit write and a failed fetch-log write make the call fail with an internal (masked) error and deliver no result; a successful fetch is delivered only after its log row is stored.
15. Fetch log rows: `unsupported-content` fetches are logged with status `unsupported-content`; rejected or failed fetches leave no row; a fetch whose body was completely read before the request context ended is stored although no result is delivered; an incomplete body is not stored. `Entries` returns rows in recording order; `Record` honours a cancelled context with an error wrapping `context.Canceled`; values are stored verbatim (parameterized SQL).
16. Session id: generated once per `Service`, the `session_id` argument or `--session` flag overrides it per call, `WithSessionID` sets the default.
17. CLI: `clodus research <web|docs|code|paper>-search <query> [--limit N] [--json]` (`--library`, `--version` only on `docs-search`) and `clodus research fetch <url> [--session S] [--json]`; `--json` prints exactly one line, equal to the MCP `structuredContent`; failures return the error (exit 1, text equal to or containing the MCP error text, nothing on stdout); wrong arguments or flags are usage errors (exit 2: `cobra.ExactArgs(1)` messages and unknown flags already map to 2 through `cli.IsUsage`). The group title is `research`; the command is not annotated `AnnotationNoStorage`.
18. `mcp` server: a `*ToolError` (also wrapped) gives `isError` with exactly its text and no error-level log; anything else, including a panic with a `ToolError` value, gives the generic text and an error-level log entry; an encoding failure of the result logs at error level with the tool name and the encoding error before the generic result; duplicate keys and keys that differ only by case (at any depth, also inside arrays) give an `isError` result whose text starts with `invalid arguments`, contains `duplicate` for repeated keys, and the handler is not called; accepted documents reach the handler as a compact re-encoding that keeps numbers exactly (for example `9007199254740993`) and leaves keys that merely resemble each other (`text`, `texts`; `k`, `kk`) alone. The handler must never see a value the schema did not validate (the `mode`/`MODE` case).
19. stdin close: an in-memory client cannot reproduce it (the SDK client waits for in-flight calls when it closes), so `TestTools_StdinCloseCancelsInFlightCall` writes JSON-RPC lines into a pipe behind `sdk.IOTransport` and closes the pipe; the provider attempt (attempt timeout 5 s) must see its context cancelled within 2 s, `Serve` must return nil, the audit entry has status `cancelled`, and no response for the call is written.
20. Wiring risk found while validating the tests (needs a decision before implementing, may need a plan amendment): in `app.Run` the first graph is built without storage and existing tests (`internal/app/storage_free_test.go` and the symlink and directory variants) require that `version`, `help`, `completion` and `config` succeed when `.clodus` is a file and do not create the state directory. The root command is built from the `clodus.commands` group and `serve` from the `clodus.mcp.tools` group; if the research tool and command constructors take `*Service` (which needs `*audit.Logger`, `*state.Store` and the loaded config), every invocation constructs storage and reads the config at root construction and those tests fail (reproduced with the reference implementation). fx has no lazy resolution (an `optional:"true"` dependency is still constructed, errors included). The constructors therefore must not depend on storage or on the research settings eagerly; the tests only call `tools.NewTools(svc)` and `tools.NewCommand(svc)` with a built service, so the production wiring may use another constructor and a late-bound service as long as these two functions exist.
21. `TestPublicOnly_Table` and `TestPublicOnly_PropertyForbiddenRangesAreRejected` contain "denied" cases that the stub (`Allow` returns false) satisfies; the tests still fail against the stub because the "allowed" public addresses are part of the same tests. Subtests are not listed separately in the traceability block.
