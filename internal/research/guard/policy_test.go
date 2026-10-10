package guard_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/provider"
)

func desc(id string) provider.Descriptor {
	return provider.Descriptor{ID: id, Classes: []provider.Class{provider.ClassWeb}}
}

// EN: localOnlyPolicy builds a policy in local-only mode with the default (base URL) rule.
// RU: localOnlyPolicy строит политику в режиме local-only с правилом по умолчанию (по базовому URL).
func localOnlyPolicy(e guard.EndpointSource, r guard.Resolver) *guard.Policy {
	return guard.NewPolicy(guard.Settings{LocalOnly: true}, e, guard.WithResolver(r))
}

// EN: expectLocalByDefault checks that a provider whose base URL is rawURL is exempt in local-only mode.
// RU: expectLocalByDefault проверяет, что провайдер с базовым URL rawURL освобожден в режиме local-only.
func expectLocalByDefault(t *testing.T, rawURL string, r *resolver) {
	t.Helper()
	p := localOnlyPolicy(endpointsOf("searx", rawURL), r)

	assert.NoError(t, p.Allow(t.Context(), desc("searx")), rawURL)
	assert.True(t, p.IsLocal(t.Context(), desc("searx")), rawURL)
}

// EN: expectExternalByDefault checks that a provider whose base URL is rawURL is rejected with local-only.
// RU: expectExternalByDefault проверяет, что провайдер с базовым URL rawURL отклоняется с причиной local-only.
func expectExternalByDefault(t *testing.T, e guard.EndpointSource, r *resolver) {
	t.Helper()
	p := localOnlyPolicy(e, r)

	requireViolation(t, p.Allow(t.Context(), desc("searx")), guard.ReasonLocalOnly, "local-only")
	assert.False(t, p.IsLocal(t.Context(), desc("searx")))
}

func TestPolicy_LocalOnlyRejectsExternalProvider(t *testing.T) {
	external := guard.NewPolicy(guard.Settings{LocalOnly: true}, endpointsOf())
	open := guard.NewPolicy(guard.Settings{}, endpointsOf())

	requireViolation(t, external.Allow(t.Context(), desc("serp")), guard.ReasonLocalOnly, "local-only")
	assert.False(t, external.IsLocal(t.Context(), desc("serp")))
	assert.NoError(t, open.Allow(t.Context(), desc("serp")), "without local-only the provider is allowed")
}

func TestPolicy_LocalOnlyAllowsExplicitLocalProvider(t *testing.T) {
	p := guard.NewPolicy(guard.Settings{LocalOnly: true, LocalProviders: []string{"searx", "crawl"}}, endpointsOf())

	assert.NoError(t, p.Allow(t.Context(), desc("searx")))
	assert.NoError(t, p.Allow(t.Context(), desc("crawl")))
	assert.True(t, p.IsLocal(t.Context(), desc("searx")))
	requireViolation(t, p.Allow(t.Context(), desc("serp")), guard.ReasonLocalOnly, "local-only")
	assert.False(t, p.IsLocal(t.Context(), desc("serp")))
}

func TestPolicy_LocalOnlyDefaultExemptsLoopbackBaseURL(t *testing.T) {
	r := newResolver()

	expectLocalByDefault(t, "http://127.0.0.1:8080", r)
	expectLocalByDefault(t, "http://127.1.2.3/search", r)
	expectLocalByDefault(t, "http://[::1]:8888/", r)

	assert.Empty(t, r.lookups(), "a literal IP is classified directly, without the resolver")
}

func TestPolicy_LocalOnlyDefaultExemptsPrivateBaseURL(t *testing.T) {
	r := newResolver()

	expectLocalByDefault(t, "http://10.1.2.3:8080", r)
	expectLocalByDefault(t, "https://172.16.0.9/", r)
	expectLocalByDefault(t, "https://172.31.255.254/", r)
	expectLocalByDefault(t, "http://192.168.0.5:8888", r)

	assert.Empty(t, r.lookups())
}

func TestPolicy_LocalOnlyDefaultExemptsLinkLocalAndULA(t *testing.T) {
	r := newResolver()

	expectLocalByDefault(t, "http://169.254.10.1:8080", r)
	expectLocalByDefault(t, "http://[fe80::1]:8080", r)
	expectLocalByDefault(t, "http://[fd00::5]:8080", r)
	expectLocalByDefault(t, "http://[fc12:3456::1]/", r)

	assert.Empty(t, r.lookups())
}

func TestPolicy_LocalOnlyDefaultResolvesName(t *testing.T) {
	r := newResolver().
		answer("searxng.internal", "10.0.0.7").
		answer("localhost", "127.0.0.1", "::1")

	expectLocalByDefault(t, "http://searxng.internal:8080", r)
	expectLocalByDefault(t, "http://localhost:8888", r)

	assert.Contains(t, r.lookups(), "searxng.internal", "the host name without the port goes through the resolver")
	assert.Contains(t, r.lookups(), "localhost")
}

func TestPolicy_LocalOnlyRejectsPublicBaseURL(t *testing.T) {
	r := newResolver().answer("search.example.test", "93.184.216.34")

	expectExternalByDefault(t, endpointsOf("searx", "https://search.example.test"), r)
	expectExternalByDefault(t, endpointsOf("searx", "http://8.8.8.8:8080"), r)
	expectExternalByDefault(t, endpointsOf("searx", "https://[2606:4700:4700::1111]/"), r)
}

func TestPolicy_LocalOnlyRejectsMixedAnswer(t *testing.T) {
	r := newResolver().answer("mixed.internal", "10.0.0.7", "93.184.216.34")

	expectExternalByDefault(t, endpointsOf("searx", "http://mixed.internal:8080"), r)
}

func TestPolicy_LocalOnlyRejectsResolutionFailure(t *testing.T) {
	failing := newResolver()
	failing.errs["down.internal"] = assert.AnError
	empty := newResolver().answer("empty.internal")

	expectExternalByDefault(t, endpointsOf("searx", "http://down.internal:8080"), failing)
	expectExternalByDefault(t, endpointsOf("searx", "http://unknown.internal:8080"), newResolver())
	expectExternalByDefault(t, endpointsOf("searx", "http://empty.internal:8080"), empty)
}

func TestPolicy_LocalOnlyRejectsProviderWithoutBaseURL(t *testing.T) {
	expectExternalByDefault(t, endpointsOf(), newResolver())
	expectExternalByDefault(t, endpointsOf("searx", ""), newResolver())
}

func TestPolicy_LocalOnlyRejectsMalformedBaseURL(t *testing.T) {
	for _, raw := range []string{"://bad", "http://", "%%%", "http://[::1", "not a url at all"} {
		expectExternalByDefault(t, endpointsOf("searx", raw), newResolver())
	}
}

func TestPolicy_ExplicitLocalProvidersOverrideDefault(t *testing.T) {
	e := endpointsOf("searx", "http://127.0.0.1:8080", "other", "http://127.0.0.1:9090")
	r := newResolver()
	p := guard.NewPolicy(guard.Settings{LocalOnly: true, LocalProviders: []string{"other-listed"}}, e, guard.WithResolver(r))

	requireViolation(t, p.Allow(t.Context(), desc("searx")), guard.ReasonLocalOnly, "local-only")
	assert.False(t, p.IsLocal(t.Context(), desc("searx")), "a loopback base URL does not exempt a provider that is not listed")
	assert.NoError(t, p.Allow(t.Context(), desc("other-listed")))
	assert.Zero(t, e.askedCount(), "the base-URL default is not consulted when the list is set")
	assert.Empty(t, r.lookups())
}

func TestPolicy_EmptyExplicitListExemptsNothing(t *testing.T) {
	e := endpointsOf("searx", "http://127.0.0.1:8080")
	p := guard.NewPolicy(guard.Settings{LocalOnly: true, LocalProviders: []string{}}, e, guard.WithResolver(newResolver()))

	requireViolation(t, p.Allow(t.Context(), desc("searx")), guard.ReasonLocalOnly, "local-only")
	assert.False(t, p.IsLocal(t.Context(), desc("searx")))
	absent := guard.NewPolicy(guard.Settings{LocalOnly: true}, e, guard.WithResolver(newResolver()))
	assert.NoError(t, absent.Allow(t.Context(), desc("searx")), "an absent key keeps the default, an empty list does not")
}

func TestPolicy_ExplicitListExemptsPublicBaseURLProvider(t *testing.T) {
	e := endpointsOf("hosted", "https://search.example.test")
	r := newResolver().answer("search.example.test", "93.184.216.34")
	p := guard.NewPolicy(guard.Settings{LocalOnly: true, LocalProviders: []string{"hosted"}}, e, guard.WithResolver(r))

	assert.NoError(t, p.Allow(t.Context(), desc("hosted")), "exactly the listed ids are exempt, whatever their base URL")
	assert.True(t, p.IsLocal(t.Context(), desc("hosted")))
}

func TestPolicy_AllowlistSkipsProviderNotListed(t *testing.T) {
	p := guard.NewPolicy(guard.Settings{ProviderAllowlist: []string{"a", "b"}}, endpointsOf())

	v := requireViolation(t, p.Allow(t.Context(), desc("c")), guard.ReasonNotAllowed, "not-allowed")
	assert.Empty(t, v.Detail)
}

func TestPolicy_EmptyAllowlistAllowsAll(t *testing.T) {
	nilList := guard.NewPolicy(guard.Settings{}, endpointsOf())
	emptyList := guard.NewPolicy(guard.Settings{ProviderAllowlist: []string{}}, endpointsOf())

	for _, id := range []string{"a", "b", "anything"} {
		assert.NoError(t, nilList.Allow(t.Context(), desc(id)))
		assert.NoError(t, emptyList.Allow(t.Context(), desc(id)))
	}
}

func TestPolicy_AllowlistedProviderPasses(t *testing.T) {
	p := guard.NewPolicy(guard.Settings{ProviderAllowlist: []string{"a", "b"}}, endpointsOf())

	require.NoError(t, p.Allow(t.Context(), desc("a")))
	require.NoError(t, p.Allow(t.Context(), desc("b")))
	assert.Error(t, p.Allow(t.Context(), desc("c")))
}

func TestPolicy_LocalOnlyCheckedBeforeAllowlist(t *testing.T) {
	p := guard.NewPolicy(guard.Settings{LocalOnly: true, ProviderAllowlist: []string{"a"}}, endpointsOf())

	requireViolation(t, p.Allow(t.Context(), desc("c")), guard.ReasonLocalOnly, "local-only")
	requireViolation(t, p.Allow(t.Context(), desc("a")), guard.ReasonLocalOnly, "local-only")
}

func TestPolicy_AllowlistAppliesToLocalProvider(t *testing.T) {
	p := guard.NewPolicy(guard.Settings{
		LocalOnly: true, LocalProviders: []string{"searx", "crawl"}, ProviderAllowlist: []string{"crawl"},
	}, endpointsOf())

	requireViolation(t, p.Allow(t.Context(), desc("searx")), guard.ReasonNotAllowed, "not-allowed")
	assert.NoError(t, p.Allow(t.Context(), desc("crawl")))
}
