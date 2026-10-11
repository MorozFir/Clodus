---
stage: test
bolt: research-gateway-guard
created: 2026-10-11T08:00:00Z
---

# Test Plan - research-gateway

## Summary

142 new test functions in 20 test files (plus the shared guard helpers `internal/research/guard/helpers_test.go`), all mapped to criteria,
6 of them property tests with fixed `math/rand` seeds (no new dependency), 0 manual criteria. Tests are written from the criteria of
`vc-01-plan.md` and the stories, not from code. All tests are hermetic: provider, file source, endpoint and resolver doubles live in the test
files of the packages (`internal/research/testutil` is not edited), git tests run `git init` in `t.TempDir()` with `GIT_CONFIG_GLOBAL=/dev/null`
and an identity passed through `-c`, the tool tests use loopback `httptest` servers. Subtests have literal names. Secret fixtures are assembled
from pieces so that no complete secret-like literal sits in the source.

Against the stubs every new test fails by assertion or by `ErrNotImplemented` (no build error, panic or timeout); all pre-existing tests still
pass. The tests were also run against a throwaway reference implementation kept outside the repository (not part of the bolt): all new tests pass
there, `-race` clean.

Decisions of the test author that the implementer must follow (the plan leaves them open):

- Rule ids of `DefaultRules()` are fixed by the tests: `aws-access-key-id`, `aws-secret-access-key`, `github-token`, `gitlab-token`, `slack-token`,
  `google-api-key`, `stripe-key`, `jwt`, `private-key`, `generic-secret-assignment`, `bearer-token`, `url-credentials`.
- `guard.FileSource` gains the optional companion interface `guard.StatSource` (`Stat(path) (size, modTime, err)`); the plan's change detection by
  size and time cannot be done with `List` and `Read` alone. `GitSource` implements both with a value receiver. A source without `Stat` is read again
  on every query.
- `guard.Resolver` is `LookupNetIP(ctx, network, host) ([]netip.Addr, error)` (satisfied by `*net.Resolver`).
- `FileSource.Read(path, limit)` returns at most `limit` bytes; the index detects an oversized file by asking for `maxFileBytes+1`.
- The allow-list patterns are tested against the matched text of a rule (unanchored patterns).
- The total limit stops reading before a file that would exceed it; the first file is indexed, the last of five 100-byte files with a 250-byte limit is not.
- A working directory that is not a git repository gives an empty file list without an error (`TestGitSource_ListOutsideRepositoryIsEmpty`);
  otherwise the existing `app.Run` tests that run in temporary non-git directories would fail.
- The existing test `internal/app/research_test.go::TestRun_ResearchWebSearchJSONWithRegisteredProvider` asserts exactly one audit record; with the
  guard module in `research.Module` the external call writes a second, per-attempt line (`local-only-and-audit#AC-2`). That test needs an amendment
  (conflict of kind test-wrong) when `internal/research/module.go` is wired.

## Tests

- `internal/audit/provider_fields_test.go` - provider and cost fields of the audit line, unchanged line without provider (audit-fields#AC-1; local-only-and-audit#AC-2) - 3 tests
- `internal/research/config/guard_config_test.go` - `research.guard` defaults, overrides, minimal length, invalid allow-list pattern (settings#AC-1; outbound-secret-guard#EC-1) - 4 tests
- `internal/research/router/reason_test.go` - `FailureReason()` of decorator errors (router-hooks#AC-1) - 5 tests
- `internal/research/router/observer_test.go` - observer calls per attempt, outcome, order, error (router-hooks#AC-2, AC-3) - 7 tests
- `internal/research/router/observer_fx_test.go` - `AsObserver` ordering, nil and invalid constructors (router-hooks#AC-2, AC-3) - 3 tests
- `internal/research/router/observer_property_test.go` - property: one observer call per attempt, `Called` matches the decorators (router-hooks#AC-2) - 1 test
- `internal/research/tools/fetchguard_test.go` - fetch guard in the tools service (fetch-guard#AC-1) - 5 tests
- `internal/research/guard/secrets_test.go` - default rules, allow-list (outbound-secret-guard#AC-1, AC-2, EC-1) - 7 tests
- `internal/research/guard/guard_test.go` - `Violation`, `CheckQuery`, `CheckFetch` (outbound-secret-guard#AC-1..3; outbound-code-fragment-guard#AC-1, AC-2; local-only-and-audit#AC-1) - 19 tests
- `internal/research/guard/fragments_test.go` - fragment index: threshold, whitespace, refresh, size, binary and total limits, errors (outbound-code-fragment-guard#AC-1, AC-3, EC-1) - 17 tests
- `internal/research/guard/git_source_test.go` - `GitSource` over temporary repositories (outbound-code-fragment-guard#AC-1) - 6 tests
- `internal/research/guard/policy_test.go` - local-only, base-URL default, explicit list, allow-list (local-only-and-audit#AC-1, AC-3; local-default#AC-1..3) - 19 tests
- `internal/research/guard/endpoints_test.go` - endpoints from the registry (local-default#AC-3) - 2 tests
- `internal/research/guard/settings_test.go` - `security` section (settings#AC-2) - 4 tests
- `internal/research/guard/observer_test.go` - audit observer (local-only-and-audit#AC-2) - 11 tests
- `internal/research/guard/decorator_router_test.go` - real router and tool service with the real guard (outbound-secret-guard#AC-1; local-only-and-audit#AC-1, AC-3; carry-over#AC-1) - 14 tests
- `internal/research/guard/module_test.go` - module graph and settings wiring (settings#AC-2; local-only-and-audit#AC-2, AC-3) - 7 tests
- `internal/research/guard/property_test.go` - five properties - 5 tests
- `internal/research/module_test.go` - `TestModule_IncludesGuard` appended (module wiring) - 1 test
- `internal/app/guard_test.go` - `app.Run` with a test provider and a temporary configuration (outbound-secret-guard#AC-1; local-only-and-audit#AC-1) - 2 tests

## Stubs

- `internal/research/guard/guard.go` - `ErrNotImplemented`, `ErrViolation`, reasons, `Violation` (empty text, `Is` false), `Guard` (`CheckQuery`, `CheckFetch` and the decorator return `ErrNotImplemented`).
- `internal/research/guard/settings.go` - `SectionName`, `Settings`; `LoadSettings` returns `ErrNotImplemented`.
- `internal/research/guard/secrets.go` - `Rule`, `Detector`; `DefaultRules` returns nil, `Scan` finds nothing.
- `internal/research/guard/fragments.go` - `FileSource`, `StatSource`, `GitSource` (methods return `ErrNotImplemented`), `Index` with options; `Find` returns `ErrNotImplemented`.
- `internal/research/guard/policy.go` - `EndpointSource`, `Resolver`, `Policy` (`Allow` returns `ErrNotImplemented`, `IsLocal` false), `NewRegistryEndpoints` (knows no provider).
- `internal/research/guard/observer.go` - `NewAuditObserver` returns an observer that returns `ErrNotImplemented`.
- `internal/research/guard/module.go` - empty `fx.Module("research-guard")`.
- `internal/research/router/observer.go` - `Observer`, `Outcome`, `ObserversGroup`, `ErrInvalidObserver`, `AsObserver` (empty option).
- `internal/research/router/router.go` - `Params.Observers`, `WithObservers` (no-op); `decorator.go` is unchanged.
- `internal/audit/audit.go` - `Event.Provider`, `Event.CostUSD`; the line is unchanged.
- `internal/research/config/config.go` - `GuardSettings`, `Settings.Guard`; defaults and validation not implemented.
- `internal/research/tools/fetchguard.go` - `FetchGuard`, `WithFetchGuard` (no-op); `service.go` - `ServiceParams.FetchGuard`.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "outbound-secret-guard#AC-1": { tests: ["internal/research/guard/secrets_test.go::TestDetector_FlagsEachDefaultRule", "internal/research/guard/secrets_test.go::TestDefaultRules_IDsAreUniqueAndCompiled", "internal/research/guard/secrets_test.go::TestDetector_ReportsRuleIDOnly", "internal/research/guard/secrets_test.go::TestDetector_FindsSecretInMultilineText", "internal/research/guard/guard_test.go::TestViolation_FailureReasonForms", "internal/research/guard/guard_test.go::TestCheckQuery_SecretRejectedWithRuleID", "internal/research/guard/guard_test.go::TestCheckQuery_ErrorDoesNotEchoSecret", "internal/research/guard/guard_test.go::TestCheckQuery_SecretInLibraryOrVersionRejected", "internal/research/guard/guard_test.go::TestCheckQuery_SecretReportedBeforeCodeFragment", "internal/research/guard/decorator_router_test.go::TestRouter_SecretQueryFailsWithSecretDetectedReason", "internal/research/guard/decorator_router_test.go::TestRouter_SecretRuleAppliesToLocalProvider", "internal/research/guard/decorator_router_test.go::TestTool_SecretQueryResultNamesRuleWithoutSecret", "internal/app/guard_test.go::TestRun_GuardRejectsSecretQuery", "internal/research/router/reason_test.go::TestRoute_DecoratorFailureReasonUsed", "internal/research/router/reason_test.go::TestRoute_WrappedFailureReasonUsed", "internal/research/router/reason_test.go::TestRoute_PlainDecoratorErrorStaysRejected", "internal/research/router/reason_test.go::TestRoute_EmptyFailureReasonStaysRejected", "internal/research/router/reason_test.go::TestRoute_AllRejectedWithReasonsIsAllFailed", "internal/research/guard/property_test.go::TestCheckQuery_PropertySecretsRejectedAndPlainWordsPass"] }
  "outbound-secret-guard#AC-2": { tests: ["internal/research/guard/secrets_test.go::TestDetector_CleanTextIsNotFlagged", "internal/research/guard/guard_test.go::TestCheckQuery_CleanQueryPasses", "internal/research/guard/guard_test.go::TestCheckQuery_UUIDAndShaLikeTokensDoNotMatchDefaultRules", "internal/research/guard/decorator_router_test.go::TestRouter_CleanQueryReachesProviderUnchanged", "internal/research/guard/property_test.go::TestCheckQuery_PropertySecretsRejectedAndPlainWordsPass"] }
  "outbound-secret-guard#AC-3": { tests: ["internal/research/guard/guard_test.go::TestCheckFetch_SecretInQueryStringRejected", "internal/research/guard/guard_test.go::TestCheckFetch_SecretInUserinfoRejected", "internal/research/guard/guard_test.go::TestCheckFetch_SecretInFragmentRejected", "internal/research/guard/guard_test.go::TestCheckFetch_SecretPercentEncodedRejected", "internal/research/guard/guard_test.go::TestCheckFetch_MalformedPercentEncodingStillScansRaw", "internal/research/guard/guard_test.go::TestCheckFetch_CleanURLPasses", "internal/research/guard/decorator_router_test.go::TestTool_SecretInFetchURLRejected"] }
  "outbound-secret-guard#EC-1": { tests: ["internal/research/guard/secrets_test.go::TestDetector_AllowlistSuppressesMatchingToken", "internal/research/guard/secrets_test.go::TestDetector_AllowlistDoesNotSuppressOtherSecret", "internal/research/config/guard_config_test.go::TestLoad_GuardOverrides", "internal/research/config/guard_config_test.go::TestLoad_InvalidAllowlistPatternNamesKey", "internal/research/guard/module_test.go::TestModule_SecretAllowlistFromSettings"] }
  "outbound-code-fragment-guard#AC-1": { tests: ["internal/research/guard/fragments_test.go::TestIndex_FindsVerbatimFragmentAtThreshold", "internal/research/guard/fragments_test.go::TestIndex_FindsFragmentWithDifferentWhitespace", "internal/research/guard/fragments_test.go::TestIndex_ReportsFirstTrackedPath", "internal/research/guard/fragments_test.go::TestIndex_FragmentOneBelowThresholdPasses", "internal/research/guard/fragments_test.go::TestIndex_ShortQueryNeverHits", "internal/research/guard/fragments_test.go::TestIndex_CountsCharactersNotBytes", "internal/research/guard/guard_test.go::TestCheckQuery_CodeFragmentRejectedWithPath", "internal/research/guard/guard_test.go::TestCheckQuery_ConfiguredThresholdApplies", "internal/research/guard/guard_test.go::TestCheckQuery_FragmentIndexErrorIsReturned", "internal/research/guard/decorator_router_test.go::TestRouter_FragmentQueryFailsWithCodeFragmentReason", "internal/research/guard/git_source_test.go::TestGitSource_ListsTrackedFilesOnly", "internal/research/guard/git_source_test.go::TestGitSource_ReadReturnsContentUpToLimit", "internal/research/guard/git_source_test.go::TestGitSource_ReadMissingFileFails", "internal/research/guard/git_source_test.go::TestGitSource_StatReportsSizeAndTime", "internal/research/guard/git_source_test.go::TestGitSource_ListOutsideRepositoryIsEmpty", "internal/research/guard/git_source_test.go::TestGitSource_IndexSeesTrackedContentOnly", "internal/research/guard/fragments_test.go::TestIndex_IsLazy", "internal/research/guard/property_test.go::TestCheckQuery_PropertyWindowsOfTrackedFiles"] }
  "outbound-code-fragment-guard#AC-2": { tests: ["internal/research/guard/guard_test.go::TestCheckQuery_ShortIdentifierPasses", "internal/research/guard/guard_test.go::TestCheckQuery_PackageNamePasses", "internal/research/guard/property_test.go::TestCheckQuery_PropertyWindowsOfTrackedFiles"] }
  "outbound-code-fragment-guard#AC-3": { tests: ["internal/research/guard/fragments_test.go::TestIndex_ReflectsAddedFile", "internal/research/guard/fragments_test.go::TestIndex_ReflectsEditedFile", "internal/research/guard/fragments_test.go::TestIndex_ReflectsRemovedFile", "internal/research/guard/fragments_test.go::TestIndex_UnchangedFilesNotReread"] }
  "outbound-code-fragment-guard#EC-1": { tests: ["internal/research/guard/fragments_test.go::TestIndex_SkipsFilesOverSizeLimit", "internal/research/guard/fragments_test.go::TestIndex_SkipsBinaryFiles", "internal/research/guard/fragments_test.go::TestIndex_StopsAtTotalLimit", "internal/research/guard/fragments_test.go::TestIndex_ListError", "internal/research/guard/fragments_test.go::TestIndex_ReadErrorSkipsFile", "internal/research/guard/fragments_test.go::TestIndex_ContextCancelled"] }
  "local-only-and-audit#AC-1": { tests: ["internal/research/guard/policy_test.go::TestPolicy_LocalOnlyRejectsExternalProvider", "internal/research/guard/policy_test.go::TestPolicy_LocalOnlyAllowsExplicitLocalProvider", "internal/research/guard/guard_test.go::TestCheckFetch_LocalOnlyRejected", "internal/research/guard/decorator_router_test.go::TestRouter_LocalOnlyNoProviderCalledAndFailureStatesLocalOnly", "internal/research/guard/decorator_router_test.go::TestTool_LocalOnlyResultStatesLocalOnly", "internal/research/guard/decorator_router_test.go::TestTool_LocalOnlyFetchRejected", "internal/app/guard_test.go::TestRun_GuardLocalOnlyConfigRejectsProvider", "internal/research/guard/property_test.go::TestRouter_PropertyLocalOnlyCallsNoExternalProvider"] }
  "local-only-and-audit#AC-2": { tests: ["internal/research/guard/observer_test.go::TestAuditObserver_WritesLineForServedCall", "internal/research/guard/observer_test.go::TestAuditObserver_WritesLineForFailedCall", "internal/research/guard/observer_test.go::TestAuditObserver_LineHasNoQueryContent", "internal/research/guard/observer_test.go::TestAuditObserver_ArgsHashCoversProviderAndQuery", "internal/research/guard/observer_test.go::TestAuditObserver_SkipsRejectedAttempt", "internal/research/guard/observer_test.go::TestAuditObserver_SkipsLocalProvider", "internal/research/guard/observer_test.go::TestAuditObserver_SkipsLocalProviderByLoopbackBaseURL", "internal/research/guard/observer_test.go::TestAuditObserver_WritesAfterCancellation", "internal/research/guard/observer_test.go::TestAuditObserver_WriteFailureIsReturned", "internal/research/guard/observer_test.go::TestAuditObserver_RetryAfterRateLimitIsSeparateLine", "internal/research/guard/observer_test.go::TestAuditObserver_EmptyQueryStillWritesLine", "internal/research/guard/decorator_router_test.go::TestRouter_AuditObserverSkipsRejectedAttempts", "internal/audit/provider_fields_test.go::TestWrite_ProviderEventHasProviderAndCost", "internal/audit/provider_fields_test.go::TestWrite_ZeroCostIsWritten", "internal/audit/provider_fields_test.go::TestWrite_EventWithoutProviderUnchanged"] }
  "local-only-and-audit#AC-3": { tests: ["internal/research/guard/policy_test.go::TestPolicy_AllowlistSkipsProviderNotListed", "internal/research/guard/policy_test.go::TestPolicy_EmptyAllowlistAllowsAll", "internal/research/guard/policy_test.go::TestPolicy_AllowlistedProviderPasses", "internal/research/guard/policy_test.go::TestPolicy_LocalOnlyCheckedBeforeAllowlist", "internal/research/guard/policy_test.go::TestPolicy_AllowlistAppliesToLocalProvider", "internal/research/guard/decorator_router_test.go::TestRouter_NotAllowedProviderSkippedNextServes", "internal/research/guard/module_test.go::TestModule_AllowlistSettingApplied"] }
  "local-default#AC-1": { tests: ["internal/research/guard/policy_test.go::TestPolicy_LocalOnlyDefaultExemptsLoopbackBaseURL", "internal/research/guard/policy_test.go::TestPolicy_LocalOnlyDefaultExemptsPrivateBaseURL", "internal/research/guard/policy_test.go::TestPolicy_LocalOnlyDefaultExemptsLinkLocalAndULA", "internal/research/guard/policy_test.go::TestPolicy_LocalOnlyDefaultResolvesName", "internal/research/guard/decorator_router_test.go::TestRouter_LocalOnlyServesSelfHostedProvider", "internal/research/guard/property_test.go::TestPolicy_PropertyLiteralAddressIsLocalIffLoopbackPrivateOrLinkLocal"] }
  "local-default#AC-2": { tests: ["internal/research/guard/policy_test.go::TestPolicy_LocalOnlyRejectsPublicBaseURL", "internal/research/guard/policy_test.go::TestPolicy_LocalOnlyRejectsMixedAnswer", "internal/research/guard/policy_test.go::TestPolicy_LocalOnlyRejectsResolutionFailure", "internal/research/guard/policy_test.go::TestPolicy_LocalOnlyRejectsProviderWithoutBaseURL", "internal/research/guard/policy_test.go::TestPolicy_LocalOnlyRejectsMalformedBaseURL", "internal/research/guard/property_test.go::TestPolicy_PropertyLiteralAddressIsLocalIffLoopbackPrivateOrLinkLocal"] }
  "local-default#AC-3": { tests: ["internal/research/guard/policy_test.go::TestPolicy_ExplicitLocalProvidersOverrideDefault", "internal/research/guard/policy_test.go::TestPolicy_EmptyExplicitListExemptsNothing", "internal/research/guard/policy_test.go::TestPolicy_ExplicitListExemptsPublicBaseURLProvider", "internal/research/guard/endpoints_test.go::TestRegistryEndpoints_ReportsBaseURLOfEnabledProviders", "internal/research/guard/endpoints_test.go::TestRegistryEndpoints_EmptyBaseURLIsNoEndpoint"] }
  "carry-over#AC-1": { tests: ["internal/research/guard/decorator_router_test.go::TestRouter_GuardRunsBeforeRetryAfterRateLimit", "internal/research/guard/decorator_router_test.go::TestRouter_GuardRejectionOnRetryStopsSecondCall", "internal/research/guard/property_test.go::TestRouter_PropertyGuardRunsOncePerAttempt"] }
  "router-hooks#AC-1": { tests: ["internal/research/router/reason_test.go::TestRoute_DecoratorFailureReasonUsed", "internal/research/router/reason_test.go::TestRoute_WrappedFailureReasonUsed", "internal/research/router/reason_test.go::TestRoute_PlainDecoratorErrorStaysRejected", "internal/research/router/reason_test.go::TestRoute_EmptyFailureReasonStaysRejected"] }
  "router-hooks#AC-2": { tests: ["internal/research/router/observer_test.go::TestRoute_ObserverSeesServedAttempt", "internal/research/router/observer_test.go::TestRoute_ObserverSeesFailedAttemptWithReason", "internal/research/router/observer_test.go::TestRoute_ObserverSeesRejectedAttemptNotCalled", "internal/research/router/observer_test.go::TestRoute_ObserverSeesRetryAsSeparateAttempt", "internal/research/router/observer_test.go::TestRoute_ObserversRunInRegistrationOrder", "internal/research/router/observer_fx_test.go::TestRouter_ObserversFromFxGroupKeepRegistrationOrder", "internal/research/router/observer_property_test.go::TestRoute_PropertyObserverOncePerAttemptAndCalledMatchesDecorators"] }
  "router-hooks#AC-3": { tests: ["internal/research/router/observer_test.go::TestRoute_ObserverErrorFailsCall", "internal/research/router/observer_test.go::TestRoute_ObserverErrorOnServedAttemptFailsCall", "internal/research/router/observer_fx_test.go::TestAsObserver_NilObserverFailsBuild", "internal/research/router/observer_fx_test.go::TestAsObserver_InvalidConstructorFails"] }
  "audit-fields#AC-1": { tests: ["internal/audit/provider_fields_test.go::TestWrite_ProviderEventHasProviderAndCost", "internal/audit/provider_fields_test.go::TestWrite_ZeroCostIsWritten", "internal/audit/provider_fields_test.go::TestWrite_EventWithoutProviderUnchanged"] }
  "fetch-guard#AC-1": { tests: ["internal/research/tools/fetchguard_test.go::TestFetch_GuardRejectionIsToolErrorWithoutRequest", "internal/research/tools/fetchguard_test.go::TestFetch_GuardPassesThrough", "internal/research/tools/fetchguard_test.go::TestFetch_GuardErrorWithoutReasonIsInternal", "internal/research/tools/fetchguard_test.go::TestFetch_NoGuardUnchanged", "internal/research/tools/fetchguard_test.go::TestFetch_RejectedFetchStillAudited", "internal/research/guard/decorator_router_test.go::TestTool_LocalOnlyFetchRejected"] }
  "settings#AC-1": { tests: ["internal/research/config/guard_config_test.go::TestLoad_GuardDefaults", "internal/research/config/guard_config_test.go::TestLoad_GuardOverrides", "internal/research/config/guard_config_test.go::TestLoad_MaxCodeFragmentTooSmallFails", "internal/research/config/guard_config_test.go::TestLoad_InvalidAllowlistPatternNamesKey"] }
  "settings#AC-2": { tests: ["internal/research/guard/settings_test.go::TestLoadSettings_Defaults", "internal/research/guard/settings_test.go::TestLoadSettings_Values", "internal/research/guard/settings_test.go::TestLoadSettings_UnknownKeyNamesPath", "internal/research/guard/settings_test.go::TestLoadSettings_SectionNameIsSecurity", "internal/research/guard/module_test.go::TestModule_SecuritySettingsApplied", "internal/research/guard/module_test.go::TestModule_UnknownSecurityKeyFailsBuild", "internal/research/guard/module_test.go::TestModule_GraphValidates", "internal/research/guard/module_test.go::TestModule_DecoratorAndObserverRegistered", "internal/research/guard/module_test.go::TestModule_FetchGuardProvided", "internal/research/module_test.go::TestModule_IncludesGuard"] }
properties:
  - { ref: "outbound-secret-guard#AC-1", test: "internal/research/guard/property_test.go::TestCheckQuery_PropertySecretsRejectedAndPlainWordsPass" }
  - { ref: "outbound-secret-guard#AC-2", test: "internal/research/guard/property_test.go::TestCheckQuery_PropertySecretsRejectedAndPlainWordsPass" }
  - { ref: "outbound-code-fragment-guard#AC-1", test: "internal/research/guard/property_test.go::TestCheckQuery_PropertyWindowsOfTrackedFiles" }
  - { ref: "outbound-code-fragment-guard#AC-2", test: "internal/research/guard/property_test.go::TestCheckQuery_PropertyWindowsOfTrackedFiles" }
  - { ref: "carry-over#AC-1", test: "internal/research/guard/property_test.go::TestRouter_PropertyGuardRunsOncePerAttempt" }
  - { ref: "router-hooks#AC-2", test: "internal/research/router/observer_property_test.go::TestRoute_PropertyObserverOncePerAttemptAndCalledMatchesDecorators" }
  - { ref: "local-only-and-audit#AC-1", test: "internal/research/guard/property_test.go::TestRouter_PropertyLocalOnlyCallsNoExternalProvider" }
  - { ref: "local-default#AC-1", test: "internal/research/guard/property_test.go::TestPolicy_PropertyLiteralAddressIsLocalIffLoopbackPrivateOrLinkLocal" }
  - { ref: "local-default#AC-2", test: "internal/research/guard/property_test.go::TestPolicy_PropertyLiteralAddressIsLocalIffLoopbackPrivateOrLinkLocal" }
extensions: {}
```

## Properties

- `outbound-secret-guard#AC-1`/`#AC-2`: any query with a generated secret of a rule with a distinctive prefix is rejected with that rule id and without the secret in the error; any query of plain words passes - `internal/research/guard/property_test.go::TestCheckQuery_PropertySecretsRejectedAndPlainWordsPass`; generator: nine rule generators, words from a fixed list
- `outbound-code-fragment-guard#AC-1`/`#AC-2`: any word-aligned window of a tracked file of at least the minimal length, among other words, is rejected with the first file holding such a fragment; a shorter window alone passes - `internal/research/guard/property_test.go::TestCheckQuery_PropertyWindowsOfTrackedFiles`; generator: 1-3 files of random code words and separators
- `carry-over#AC-1`: the guard decorator runs exactly once before each provider attempt, the retry included - `internal/research/guard/property_test.go::TestRouter_PropertyGuardRunsOncePerAttempt`; generator: 1-4 providers with six outcome kinds
- `router-hooks#AC-2`: one observer call per attempt, `Called` true exactly for accepted attempts - `internal/research/router/observer_property_test.go::TestRoute_PropertyObserverOncePerAttemptAndCalledMatchesDecorators`; generator: 1-5 providers, six outcomes, random rejections
- `local-only-and-audit#AC-1`: with local-only and no list, providers without base URL or with a public address are never called - `internal/research/guard/property_test.go::TestRouter_PropertyLocalOnlyCallsNoExternalProvider`; generator: 1-5 providers over eight base-URL kinds
- `local-default#AC-1`/`#AC-2`: a literal-IP base URL is local iff loopback, private or link-local - `internal/research/guard/property_test.go::TestPolicy_PropertyLiteralAddressIsLocalIffLoopbackPrivateOrLinkLocal`; generator: random IPv4/IPv6 and addresses near the special ranges

## Manual Criteria

None.

## Extensions

None yet.

## Amendments

- Conflict `c-e78e5541626d` (resolved as test-wrong, approved by the human): `internal/app/research_test.go::TestRun_ResearchWebSearchJSONWithRegisteredProvider` expected one audit line. With the guard wired, a search through a non-local provider writes two lines: the per-attempt line (provider `fake`, cost) and the per-tool-call line. The test now requires two lines, both with tool `research_web_search` and status `ok`, exactly one with provider `fake`, and no query text in the audit text.
