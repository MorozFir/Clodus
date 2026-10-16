package guard_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/mcp"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
)

var allClasses = []provider.Class{provider.ClassWeb, provider.ClassDocs, provider.ClassCode, provider.ClassPaper}

func fakeFor(id string) *testutil.Fake { return testutil.NewFake(id, allClasses...) }

func asProviders(ps ...provider.Provider) []provider.Provider { return ps }

func noWait(ctx context.Context, _ time.Duration) error { return ctx.Err() }

// EN: rig is a real router with the real guard decorator over provider doubles.
// RU: rig - настоящий маршрутизатор с настоящим декоратором охранника над двойниками провайдеров.
type rig struct {
	router *router.Router
	guard  *guard.Guard
	reg    *provider.Registry
}

// EN: buildRig wires the registry, the policy over the registry endpoints, the guard and the router; extra options come last.
// RU: buildRig связывает реестр, политику над адресами реестра, охранника и маршрутизатор; дополнительные опции идут последними.
func buildRig(t *testing.T, s guard.Settings, src guard.FileSource, res guard.Resolver, providers []provider.Provider, opts ...router.Option) *rig {
	t.Helper()
	reg, settings := testutil.NewRegistry(t, providers...)
	if res == nil {
		res = newResolver()
	}
	policy := guard.NewPolicy(s, guard.NewRegistryEndpoints(reg), guard.WithResolver(res))
	g := guard.New(newDetector(t), guard.NewIndex(src, 80), policy)
	all := append([]router.Option{
		router.WithClock(testutil.FixedClock()), router.WithSleep(noWait), router.WithDecorators(g.Decorator()),
	}, opts...)
	return &rig{router: router.New(reg, settings, all...), guard: g, reg: reg}
}

func reasonsOf(t *testing.T, err error) []router.Failure {
	t.Helper()
	var all *router.AllFailedError
	require.ErrorAs(t, err, &all)
	return all.Failures
}

func TestRouter_SecretQueryFailsWithSecretDetectedReason(t *testing.T) {
	a, b := fakeFor("a"), fakeFor("b")
	r := buildRig(t, guard.Settings{}, newMemSource(), nil, asProviders(a, b))

	_, err := r.router.Route(t.Context(), webQuery("why does "+fixtureGitHub+" fail"))

	assert.Equal(t, []router.Failure{
		{Provider: "a", Reason: "secret-detected:" + ruleGitHub},
		{Provider: "b", Reason: "secret-detected:" + ruleGitHub},
	}, reasonsOf(t, err))
	assert.Equal(t, 0, a.Calls(), "no provider is called with a secret")
	assert.Equal(t, 0, b.Calls())
	assert.NotContains(t, err.Error(), fixtureGitHub, "the failure text never echoes the secret")
}

func TestRouter_CleanQueryReachesProviderUnchanged(t *testing.T) {
	a := fakeFor("a").Describe(func(d *provider.Descriptor) { d.SupportsVersions = true })
	r := buildRig(t, guard.Settings{}, newMemSource("x.go", ledgerSource), nil, asProviders(a))
	q := provider.Query{Class: provider.ClassDocs, Text: "http client timeouts", Limit: 3, Library: "net/http", Version: "1.24"}

	res, err := r.router.Route(t.Context(), q)

	require.NoError(t, err)
	assert.Equal(t, "a", res.ServedBy)
	require.Equal(t, 1, a.Calls())
	assert.Equal(t, q, a.Queries()[0], "a clean query reaches the provider unchanged")
}

func TestRouter_FragmentQueryFailsWithCodeFragmentReason(t *testing.T) {
	a := fakeFor("a")
	r := buildRig(t, guard.Settings{}, newMemSource("ledger/store.go", ledgerSource), nil, asProviders(a))

	_, err := r.router.Route(t.Context(), webQuery("explain "+frag(ledgerSource, 10, 100)))

	assert.Equal(t, []router.Failure{{Provider: "a", Reason: "code-fragment:ledger/store.go"}}, reasonsOf(t, err))
	assert.Equal(t, 0, a.Calls())
}

func TestRouter_LocalOnlyNoProviderCalledAndFailureStatesLocalOnly(t *testing.T) {
	plain := fakeFor("plain")
	hosted := urlProvider{Fake: fakeFor("hosted"), url: "https://search.example.test"}
	named := urlProvider{Fake: fakeFor("named"), url: "http://mixed.internal:8080"}
	res := newResolver().answer("search.example.test", "93.184.216.34").answer("mixed.internal", "10.0.0.7", "93.184.216.34")
	r := buildRig(t, guard.Settings{LocalOnly: true}, newMemSource(), res, asProviders(plain, hosted, named))

	_, err := r.router.Route(t.Context(), webQuery("clean question"))

	assert.Equal(t, []router.Failure{
		{Provider: "plain", Reason: "local-only"}, {Provider: "hosted", Reason: "local-only"}, {Provider: "named", Reason: "local-only"},
	}, reasonsOf(t, err))
	assert.Contains(t, err.Error(), "local-only")
	assert.Equal(t, 0, plain.Calls())
	assert.Equal(t, 0, hosted.Calls(), "no external request is made")
	assert.Equal(t, 0, named.Calls())
}

func TestRouter_LocalOnlyServesSelfHostedProvider(t *testing.T) {
	external := fakeFor("serp")
	searx := urlProvider{Fake: fakeFor("searx"), url: "http://127.0.0.1:8080"}
	r := buildRig(t, guard.Settings{LocalOnly: true}, newMemSource(), nil, asProviders(external, searx))

	res, err := r.router.Route(t.Context(), webQuery("clean question"))

	require.NoError(t, err)
	assert.Equal(t, "searx", res.ServedBy)
	assert.Equal(t, []router.Failure{{Provider: "serp", Reason: "local-only"}}, res.Failures)
	assert.Equal(t, 0, external.Calls())
	assert.Equal(t, 1, searx.Calls())
}

func TestRouter_SecretRuleAppliesToLocalProvider(t *testing.T) {
	searx := urlProvider{Fake: fakeFor("searx"), url: "http://127.0.0.1:8080"}
	r := buildRig(t, guard.Settings{LocalOnly: true}, newMemSource(), nil, asProviders(searx))

	_, err := r.router.Route(t.Context(), webQuery("check "+fixtureGitHub))

	assert.Equal(t, []router.Failure{{Provider: "searx", Reason: "secret-detected:" + ruleGitHub}}, reasonsOf(t, err),
		"a self-hosted backend may forward queries, so the secret rule still applies")
	assert.Equal(t, 0, searx.Calls())
}

func TestRouter_NotAllowedProviderSkippedNextServes(t *testing.T) {
	a, b, c := fakeFor("a"), fakeFor("b"), fakeFor("c")
	r := buildRig(t, guard.Settings{ProviderAllowlist: []string{"b", "c"}}, newMemSource(), nil, asProviders(a, b, c))

	res, err := r.router.Route(t.Context(), webQuery("clean question"))

	require.NoError(t, err)
	assert.Equal(t, "b", res.ServedBy)
	assert.Equal(t, []router.Failure{{Provider: "a", Reason: "not-allowed"}}, res.Failures)
	assert.Equal(t, 0, a.Calls())
	assert.Equal(t, 0, c.Calls())
}

func TestRouter_GuardRunsBeforeRetryAfterRateLimit(t *testing.T) {
	var mu sync.Mutex
	acceptedByGuard := 0
	counter := func(context.Context, router.Attempt) error {
		mu.Lock()
		defer mu.Unlock()
		acceptedByGuard++
		return nil
	}
	calls := 0
	a := fakeFor("a").Do(func(ctx context.Context, q provider.Query) (provider.Response, error) {
		calls++
		if calls == 1 {
			return provider.Response{}, &provider.RateLimitError{RetryAfter: time.Second}
		}
		return testutil.Succeed("a", 1)(ctx, q)
	})
	r := buildRig(t, guard.Settings{}, newMemSource(), nil, asProviders(a), router.WithDecorators(counter))

	res, err := r.router.Route(t.Context(), webQuery("clean question"))

	require.NoError(t, err)
	assert.Equal(t, "a", res.ServedBy)
	assert.Equal(t, 2, a.Calls(), "the provider was called twice: the attempt and the retry")
	assert.Equal(t, 2, acceptedByGuard, "the guard ran and accepted before each of the two attempts")
}

func TestRouter_GuardRejectionOnRetryStopsSecondCall(t *testing.T) {
	src := newMemSource("other.go", "package other\n")
	a := fakeFor("a").Do(func(context.Context, provider.Query) (provider.Response, error) {
		src.put("late/store.go", ledgerSource)
		return provider.Response{}, &provider.RateLimitError{RetryAfter: time.Second}
	})
	r := buildRig(t, guard.Settings{}, src, nil, asProviders(a))

	_, err := r.router.Route(t.Context(), webQuery("explain "+frag(ledgerSource, 10, 100)))

	assert.Equal(t, 1, a.Calls(), "the guard rejects the retry, so the second provider call never happens")
	assert.Equal(t, []router.Failure{{Provider: "a", Reason: "code-fragment:late/store.go"}}, reasonsOf(t, err))
}

func TestRouter_AuditObserverSkipsRejectedAttempts(t *testing.T) {
	logger, dir := testutil.OpenAudit(t)
	a, b := fakeFor("a"), fakeFor("b")
	reg, settings := testutil.NewRegistry(t, a, b)
	policy := guard.NewPolicy(guard.Settings{ProviderAllowlist: []string{"b"}}, guard.NewRegistryEndpoints(reg))
	g := guard.New(newDetector(t), guard.NewIndex(newMemSource(), 80), policy)
	r := router.New(reg, settings, router.WithSleep(noWait), router.WithClock(testutil.FixedClock()),
		router.WithDecorators(g.Decorator()), router.WithObservers(guard.NewAuditObserver(logger, policy)))

	res, err := r.Route(t.Context(), webQuery("clean question"))

	require.NoError(t, err)
	assert.Equal(t, "b", res.ServedBy)
	lines := readAuditLines(t, dir)
	require.Len(t, lines, 1, "the attempt rejected by the allow-list is not an external call")
	assert.Equal(t, "b", lines[0].Provider)
	assert.Equal(t, "ok", lines[0].Status)
}

// EN: toolRig is the real tool service over the real router and the real guard.
// RU: toolRig - настоящий сервис инструментов над настоящим маршрутизатором и настоящим охранником.
type toolRig struct {
	svc     *tools.Service
	hits    *atomic.Int64
	pageURL string
	auditAt string
}

func buildToolRig(t *testing.T, s guard.Settings, providers []provider.Provider) *toolRig {
	t.Helper()
	var hits atomic.Int64
	page := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		hits.Add(1)
		w.Header().Set("Content-Type", "text/plain")
		_, _ = w.Write([]byte("page text"))
	}))
	t.Cleanup(page.Close)
	rg := buildRig(t, s, newMemSource(), nil, providers)
	store := testutil.OpenStore(t)
	auditLog, auditDir := testutil.OpenAudit(t)
	fetcher := fetch.New(testutil.Settings().Fetch, fetch.WithPolicy(testutil.AllowServers(page)))
	svc := tools.NewService(rg.router, fetcher, fetch.NewLog(store.DB()), auditLog,
		tools.WithClock(testutil.FixedClock()), tools.WithFetchGuard(rg.guard))
	return &toolRig{svc: svc, hits: &hits, pageURL: page.URL, auditAt: auditDir}
}

func TestTool_SecretQueryResultNamesRuleWithoutSecret(t *testing.T) {
	a := fakeFor("a")
	rg := buildToolRig(t, guard.Settings{}, asProviders(a))

	_, err := rg.svc.Search(t.Context(), provider.ClassWeb, tools.SearchInput{Query: "why does " + fixtureGitHub + " fail"})

	var toolErr *mcp.ToolError
	require.ErrorAs(t, err, &toolErr, "the client receives a tool error")
	assert.Contains(t, toolErr.Text, "secret-detected:"+ruleGitHub)
	assert.NotContains(t, toolErr.Text, fixtureGitHub)
	assert.NotContains(t, toolErr.Text, "A1b2C3d4E5f6")
	assert.NotContains(t, testutil.ReadAuditText(t, rg.auditAt), "A1b2C3d4E5f6", "the audit log never holds the secret")
	assert.Equal(t, 0, a.Calls())
}

func TestTool_LocalOnlyResultStatesLocalOnly(t *testing.T) {
	a, b := fakeFor("a"), fakeFor("b")
	rg := buildToolRig(t, guard.Settings{LocalOnly: true}, asProviders(a, b))

	_, err := rg.svc.Search(t.Context(), provider.ClassCode, tools.SearchInput{Query: "clean question"})

	var toolErr *mcp.ToolError
	require.ErrorAs(t, err, &toolErr)
	assert.Contains(t, toolErr.Text, "a: local-only")
	assert.Contains(t, toolErr.Text, "b: local-only", "the result states local-only for every provider")
	assert.Equal(t, 0, a.Calls()+b.Calls(), "no external request is made")
}

func TestTool_LocalOnlyFetchRejected(t *testing.T) {
	rg := buildToolRig(t, guard.Settings{LocalOnly: true}, asProviders(fakeFor("a")))

	_, err := rg.svc.Fetch(t.Context(), tools.FetchInput{URL: rg.pageURL + "/page", SessionID: "s"})

	var toolErr *mcp.ToolError
	require.ErrorAs(t, err, &toolErr)
	assert.Equal(t, "fetch rejected: local-only", toolErr.Text)
	assert.Equal(t, int64(0), rg.hits.Load(), "no fetch request is made in local-only mode")
}

func TestTool_SecretInFetchURLRejected(t *testing.T) {
	rg := buildToolRig(t, guard.Settings{}, asProviders(fakeFor("a")))

	_, err := rg.svc.Fetch(t.Context(), tools.FetchInput{URL: rg.pageURL + "/page?token=" + fixtureGitHub, SessionID: "s"})

	var toolErr *mcp.ToolError
	require.ErrorAs(t, err, &toolErr)
	assert.Equal(t, "fetch rejected: secret-detected:"+ruleGitHub, toolErr.Text)
	assert.Equal(t, int64(0), rg.hits.Load())
	_, cleanErr := rg.svc.Fetch(t.Context(), tools.FetchInput{URL: rg.pageURL + "/page?lang=en", SessionID: "s"})
	require.NoError(t, cleanErr, "a clean URL is fetched")
	assert.Equal(t, int64(1), rg.hits.Load())
}
