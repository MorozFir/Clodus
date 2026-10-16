---
stage: test
bolt: research-gateway-keyless-providers
created: 2026-10-16T09:00:00Z
---

# Test Plan - research-gateway

## Summary

41 top-level tests in 8 test files plus a helper file (3 are property tests). All tests are hermetic: HTTP adapters (`arxiv`, `github-search`) run against
`httptest` servers that replay trimmed recorded responses from `bench/search/testdata/fixtures`; MCP adapters (`deepwiki`,
`context7`) run against an in-process MCP server from `github.com/modelcontextprotocol/go-sdk` v1.8.0 behind `httptest`.
Credentials come from the map-backed `testutil.Resolver` (`secrets.ErrNotFound` when absent). Cancellation tests use a hanging
server (no headers, headers plus a partial body, already ended context) with a 2 s bound and a goroutine and connection count
check. Log and error tests put a unique marker in the query text and library, capture records with a `slog` handler and also
check that credentials never appear. Registry tests use `provider.NewStaticRegistry`. Option names fixed by the stubs:
`WithBaseURL` (HTTP APIs), `WithEndpoint` (MCP adapters), `WithHTTPClient`, `WithLogger`, `WithSleep`; `NewContext7` and
`NewGitHubSearch` take a `provider.CredentialResolver`. Query mapping: `Query.Library` is the repository for `deepwiki` and the
library name for `context7`. Behaviour fixed by the tests beyond the plan text:

- `deepwiki` item: URL `https://deepwiki.com/<repo>`, title contains the repository, snippet holds the answer.
- `context7` calls `resolve-library-id` (`query`, `libraryName`) then `query-docs` (`libraryId`, `query`), sends `Authorization: Bearer <key>` on every request, returns one item per snippet (URL from the `Source:` line, title from the heading); "No documentation matched" and an unresolvable library are empty responses.
- `github-search` sends `q` and `per_page` (from `Limit`), merges repositories and code hits under the limit, sends the token in `Authorization` on every request, retries 502/503/504 once after `WithSleep`, maps 429 and 403 with `X-RateLimit-Remaining: 0` to `*provider.RateLimitError` (delay from `Retry-After`) without retry.
- Every failing adapter logs through the injected logger a record with attribute `provider=<id>`; the error text names the provider id (and the HTTP status for `arxiv` and `github-search`).

## Tests

- `internal/research/providers/free/arxiv_test.go` - recorded Atom feed, limit, empty feed, HTTP errors, malformed XML (`#AC-1`)
- `internal/research/providers/free/deepwiki_test.go` - recorded answer, skip without repository, tool error (`#AC-1`)
- `internal/research/providers/free/context7_test.go` - resolve and query recorded docs, bearer key, no match, unresolved library, tool error (`#AC-1`, `#AC-2`)
- `internal/research/providers/free/githubsearch_test.go` - recorded repository and code search, limit, token header and code search, no-token mode, 503 retry, rate limits, malformed JSON (`#AC-1`, `#EC-1`)
- `internal/research/providers/free/contract_test.go` - descriptors, item shape, cancellation and deadline per adapter, goroutine and connection leak, log and error hygiene (`#AC-1`, `#AC-4`, `#AC-5`)
- `internal/research/providers/free/property_test.go` - three properties (`#AC-1`, `#AC-4`, `#AC-5`)
- `internal/research/providers/free/registry_test.go` - keyless-only enablement, Context7 with key, GitHub without token (`#AC-2`)
- `internal/research/providers/free/helpers_test.go` - fakes and helpers (no tests)
- `internal/research/config/defaults_test.go` - strict decode, order and provider list of the decision report (`#AC-3`)
- Fixtures: `internal/research/providers/free/testdata/{arxiv-feed.xml,deepwiki-answer.json,context7-resolve.json,context7-docs.json,github-repositories.json,github-code.json}`

## Stubs

- `internal/research/providers/free/free.go` - `ErrNotImplemented`, `Option`, `SleepFunc`, `WithBaseURL`, `WithEndpoint`, `WithHTTPClient`, `WithLogger`, `WithSleep`
- `internal/research/providers/free/arxiv.go` - `NewArxiv`; `Descriptor` holds the id only; `Search` returns `ErrNotImplemented`
- `internal/research/providers/free/deepwiki.go` - `NewDeepWiki`; same shape
- `internal/research/providers/free/context7.go` - `NewContext7(resolver, opts...)`; same shape
- `internal/research/providers/free/githubsearch.go` - `NewGitHubSearch(resolver, opts...)`; same shape
- `internal/research/config/embed.go` - `DefaultsYAML` embedded from `defaults.yaml`
- `internal/research/config/defaults.yaml` - `providers: []` placeholder

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "keyless-baseline-providers#AC-1":
    tests:
      - "internal/research/providers/free/arxiv_test.go::TestArxiv_ParsesRecordedFeed"
      - "internal/research/providers/free/arxiv_test.go::TestArxiv_LimitTruncatesItems"
      - "internal/research/providers/free/arxiv_test.go::TestArxiv_EmptyFeedIsEmptyResponse"
      - "internal/research/providers/free/arxiv_test.go::TestArxiv_HTTPErrorIsError"
      - "internal/research/providers/free/arxiv_test.go::TestArxiv_MalformedXMLIsError"
      - "internal/research/providers/free/deepwiki_test.go::TestDeepWiki_AnswersRecordedQuestion"
      - "internal/research/providers/free/deepwiki_test.go::TestDeepWiki_NoRepositorySkipsWithoutCall"
      - "internal/research/providers/free/deepwiki_test.go::TestDeepWiki_ToolErrorIsError"
      - "internal/research/providers/free/context7_test.go::TestContext7_ResolvesAndQueriesRecordedDocs"
      - "internal/research/providers/free/context7_test.go::TestContext7_SendsBearerKey"
      - "internal/research/providers/free/context7_test.go::TestContext7_NoDocumentationMatchedIsEmpty"
      - "internal/research/providers/free/context7_test.go::TestContext7_UnresolvedLibraryIsEmpty"
      - "internal/research/providers/free/context7_test.go::TestContext7_ToolErrorIsError"
      - "internal/research/providers/free/githubsearch_test.go::TestGitHub_RepositoriesRecorded"
      - "internal/research/providers/free/githubsearch_test.go::TestGitHub_CodeSearchRecorded"
      - "internal/research/providers/free/githubsearch_test.go::TestGitHub_LimitCapsMergedItems"
      - "internal/research/providers/free/githubsearch_test.go::TestGitHub_503RetriedOnce"
      - "internal/research/providers/free/githubsearch_test.go::TestGitHub_503TwiceIsError"
      - "internal/research/providers/free/githubsearch_test.go::TestGitHub_RetryWaitHonoursCancellation"
      - "internal/research/providers/free/githubsearch_test.go::TestGitHub_RateLimitedMapsToRateLimitError"
      - "internal/research/providers/free/githubsearch_test.go::TestGitHub_ForbiddenWithoutLimitIsPlainError"
      - "internal/research/providers/free/githubsearch_test.go::TestGitHub_MalformedJSONIsError"
      - "internal/research/providers/free/contract_test.go::TestContract_DescriptorsMatchDecisionReport"
      - "internal/research/providers/free/contract_test.go::TestContract_ItemsHaveURLTitleProvider"
  "keyless-baseline-providers#AC-2":
    tests:
      - "internal/research/providers/free/registry_test.go::TestRegistry_NoCredentialsEnablesKeylessOnly"
      - "internal/research/providers/free/registry_test.go::TestRegistry_Context7EnabledWithKey"
      - "internal/research/providers/free/registry_test.go::TestRegistry_GitHubStillEnabledWithoutToken"
  "keyless-baseline-providers#AC-3":
    tests:
      - "internal/research/config/defaults_test.go::TestDefaults_OrderEqualsDecisionReport"
      - "internal/research/config/defaults_test.go::TestDefaults_ProvidersListed"
      - "internal/research/config/defaults_test.go::TestDefaults_DecodesIntoSettings"
  "keyless-baseline-providers#AC-4":
    tests:
      - "internal/research/providers/free/contract_test.go::TestContract_CancelledContextReturnsPromptly"
      - "internal/research/providers/free/contract_test.go::TestContract_DeadlineExceededReturnsPromptly"
      - "internal/research/providers/free/contract_test.go::TestContract_NoGoroutineLeakAfterCancel"
  "keyless-baseline-providers#AC-5":
    tests:
      - "internal/research/providers/free/contract_test.go::TestContract_LogsNeverContainQuery"
      - "internal/research/providers/free/contract_test.go::TestContract_ErrorsNeverContainQuery"
      - "internal/research/providers/free/contract_test.go::TestContract_LogsNeverContainRepositoryOrLibrary"
  "keyless-baseline-providers#EC-1":
    tests:
      - "internal/research/providers/free/githubsearch_test.go::TestGitHub_TokenSendsAuthorizationAndEnablesCodeSearch"
      - "internal/research/providers/free/githubsearch_test.go::TestGitHub_NoTokenRepositoriesOnlyNoHeader"
properties:
  - { ref: "keyless-baseline-providers#AC-5", test: "internal/research/providers/free/property_test.go::TestProperty_NoQueryContentInLogsOrErrors" }
  - { ref: "keyless-baseline-providers#AC-4", test: "internal/research/providers/free/property_test.go::TestProperty_ContextEndReturnsPromptlyWithContextError" }
  - { ref: "keyless-baseline-providers#AC-1", test: "internal/research/providers/free/property_test.go::TestProperty_RecordedItemsAreWellFormedAndLimited" }
extensions:
  "f-62506fdd36ee": { tests: ["internal/research/providers/free/findings_round1_test.go::TestArxiv_ErrorEntryIsProviderFailure", "internal/research/providers/free/findings_round1_test.go::TestArxiv_EmptyTextRejectedBeforeRequest"], epoch: 4 }
  "f-afef7866bb2b": { tests: ["internal/research/module_free_test.go::TestModule_RegistersFreeProviders"], epoch: 4 }
  "f-b53a4bf950a2": { tests: ["internal/research/providers/free/findings_round1_test.go::TestArxiv_NonHTTPSchemeLinkSkipped", "internal/research/providers/free/findings_round1_test.go::TestContext7_NonHTTPSchemeSourceSkipped"], epoch: 4 }
```

## Properties

- `keyless-baseline-providers#AC-5`: For any query text, library and failure kind (HTTP 500, connection reset, malformed body, MCP tool error), every log record and returned error of every adapter SHALL NOT contain the query text, the library value, their URL-escaped forms or a credential - `internal/research/providers/free/property_test.go::TestProperty_NoQueryContentInLogsOrErrors`; generator: seeded random token plus a suffix over `abc XYZ-_.:/&=%+` and non-ASCII runes, 6 draws per adapter and failure kind
- `keyless-baseline-providers#AC-4`: For any adapter, end point of the context (before the call, waiting for headers, reading the body), kind (cancel or deadline) and delay of 0-150 ms, `Search` SHALL return within 2 s after the end with an error that wraps the context error - `internal/research/providers/free/property_test.go::TestProperty_ContextEndReturnsPromptlyWithContextError`; generator: seeded random mode, kind and delay, 6 draws per adapter
- `keyless-baseline-providers#AC-1`: For any recorded response and limit 0-6, an adapter SHALL return only items with a non-empty URL and its own provider id, and at most `Query.Limit` items when the limit is positive - `internal/research/providers/free/property_test.go::TestProperty_RecordedItemsAreWellFormedAndLimited`; generator: seeded random limit, 8 draws per adapter

## Manual Criteria

None.

## Extensions

- `f-62506fdd36ee` (epoch 4): arXiv error entry in a 200 Atom feed is returned as a search result - `internal/research/providers/free/findings_round1_test.go::TestArxiv_ErrorEntryIsProviderFailure`, `internal/research/providers/free/findings_round1_test.go::TestArxiv_EmptyTextRejectedBeforeRequest`
- `f-afef7866bb2b` (epoch 4): free.Module wiring into research.Module is not observed by any test - `internal/research/module_free_test.go::TestModule_RegistersFreeProviders` (not-reproduced: the wiring is correct, the test passes against the current code)
- `f-b53a4bf950a2` (epoch 4): Result URL validated by the prefix "http" instead of the parsed scheme - `internal/research/providers/free/findings_round1_test.go::TestArxiv_NonHTTPSchemeLinkSkipped`, `internal/research/providers/free/findings_round1_test.go::TestContext7_NonHTTPSchemeSourceSkipped`

Amendment (conflict c-b7fbe3888fac, test-wrong, approved): `internal/research/providers/free/helpers_test.go` `newHangServer` now drains the request body before waiting on context/release. Reason: the hang server did not read the body, so net/http could not detect client disconnects and `httptest.Server.Close` blocked (TestContract_NoGoroutineLeakAfterCancel, deepwiki/context7 MCP POSTs).

Amendment (conflict c-49585f0fcf2e, test-wrong, approved): `internal/research/module_test.go` `TestModule_CredentialsResolveThroughTheSecretsModule` now selects the entry with descriptor id `keyed` from `registry.List()` instead of asserting a single entry. Reason: the registry now holds the free providers registered by `free.Module`; the Enabled and enabled-IDs assertions are unchanged.
