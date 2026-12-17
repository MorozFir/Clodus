package ratelimit_test

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

var webQuery = provider.Query{Class: provider.ClassWeb, Text: "query"}

func noWait(ctx context.Context, _ time.Duration) error { return ctx.Err() }

// EN: routerOver builds a router over the fakes with the decorators; the retry wait does not sleep.
// RU: routerOver строит маршрутизатор поверх двойников с декораторами; ожидание перед повтором не спит.
func routerOver(t *testing.T, fakes []*testutil.Fake, decorators ...router.Decorator) *router.Router {
	t.Helper()
	providers := make([]provider.Provider, 0, len(fakes))
	for _, f := range fakes {
		providers = append(providers, f)
	}
	reg, settings := testutil.NewRegistry(t, providers...)
	return router.New(reg, settings, router.WithDecorators(decorators...), router.WithSleep(noWait), router.WithClock(testutil.FixedClock()))
}

func failedProviders(res router.Result) []string {
	ids := make([]string, 0, len(res.Failures))
	for _, f := range res.Failures {
		ids = append(ids, f.Provider)
	}
	return ids
}

func TestRouter_RateLimitedProviderFallsBackWithReasonRateLimit(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{"a": {Rate: 1, Interval: time.Hour}})
	a := testutil.NewFake("a", provider.ClassWeb)
	b := testutil.NewFake("b", provider.ClassWeb)
	r := routerOver(t, []*testutil.Fake{a, b}, e.limiter.Decorator())

	first, err := r.Route(context.Background(), webQuery)
	require.NoError(t, err)
	second, err := r.Route(context.Background(), webQuery)

	require.NoError(t, err)
	assert.Equal(t, "a", first.ServedBy)
	assert.Equal(t, "b", second.ServedBy, "the rate-limited provider is skipped and the next one serves")
	assert.Equal(t, []string{"a"}, failedProviders(second))
	assert.Equal(t, 1, a.Calls(), "the skipped provider is not called")
	assert.Equal(t, 1, b.Calls())
	failure := countsOf(t, e.tracker, "s-main", "a").LastFailure
	require.NotNil(t, failure)
	assert.Equal(t, ratelimit.ReasonRateLimit, failure.Reason)
}

func TestRouter_WaitingProviderServesAfterTheWait(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{"a": {Rate: 1, Interval: 3 * time.Second, MaxWait: 10 * time.Second}})
	a := testutil.NewFake("a", provider.ClassWeb)
	b := testutil.NewFake("b", provider.ClassWeb)
	r := routerOver(t, []*testutil.Fake{a, b}, e.limiter.Decorator())

	for range 2 {
		res, err := r.Route(context.Background(), webQuery)
		require.NoError(t, err)
		assert.Equal(t, "a", res.ServedBy, "within max wait the provider is waited for, not skipped")
		assert.Empty(t, res.Failures)
	}

	assert.Equal(t, 3*time.Second, e.clock.Slept())
	assert.Zero(t, b.Calls())
}

func TestRouter_QuotaExhaustedProviderFallsBackWithReasonQuota(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{"a": {Rate: 100, Interval: time.Minute, Quota: 2}})
	a := testutil.NewFake("a", provider.ClassWeb)
	b := testutil.NewFake("b", provider.ClassWeb)
	r := routerOver(t, []*testutil.Fake{a, b}, e.limiter.Decorator())

	var served []string
	var last router.Result
	for range 3 {
		res, err := r.Route(context.Background(), webQuery)
		require.NoError(t, err)
		served = append(served, res.ServedBy)
		last = res
	}

	assert.Equal(t, []string{"a", "a", "b"}, served)
	assert.Equal(t, []string{"a"}, failedProviders(last))
	assert.Equal(t, 2, a.Calls())
	failure := countsOf(t, e.tracker, "s-main", "a").LastFailure
	require.NotNil(t, failure)
	assert.Equal(t, ratelimit.ReasonQuota, failure.Reason)
	e.clock.Set(time.Date(2026, 10, 17, 0, 0, 1, 0, time.UTC))
	next, err := r.Route(context.Background(), webQuery)
	require.NoError(t, err)
	assert.Equal(t, "a", next.ServedBy, "the provider serves again on the next UTC day")
}

func TestRouter_StorageFailureSkipsTheProviderInsteadOfCallingIt(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{"a": {Rate: 10, Interval: time.Minute, Quota: 5}})
	a := testutil.NewFake("a", provider.ClassWeb)
	b := testutil.NewFake("b", provider.ClassWeb)
	r := routerOver(t, []*testutil.Fake{a, b}, e.limiter.Decorator())
	first, err := r.Route(context.Background(), webQuery)
	require.NoError(t, err)
	require.Equal(t, "a", first.ServedBy)
	require.NoError(t, e.store.Close())

	_, err = r.Route(context.Background(), webQuery)

	require.Error(t, err, "with the storage down no provider is called")
	assert.Equal(t, 1, a.Calls())
	assert.Equal(t, 0, b.Calls())
}

// EN: flaky answers HTTP 429 once and then succeeds.
// RU: flaky отвечает HTTP 429 один раз, а затем успешно.
func flaky(id string) *testutil.Fake {
	var mu sync.Mutex
	calls := 0
	ok := testutil.Succeed(id, 1)
	return testutil.NewFake(id, provider.ClassWeb).Do(func(ctx context.Context, q provider.Query) (provider.Response, error) {
		mu.Lock()
		calls++
		n := calls
		mu.Unlock()
		if n == 1 {
			return provider.Response{}, &provider.RateLimitError{}
		}
		return ok(ctx, q)
	})
}

func TestRouter_DecoratorsRunBeforeEveryAttemptIncludingRetryAfter429(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{"a": {Rate: 100, Interval: time.Minute}})
	a := flaky("a")
	var mu sync.Mutex
	var events []string
	record := func(name string) {
		mu.Lock()
		defer mu.Unlock()
		events = append(events, name)
	}
	guard := func() router.Decorator {
		return func(context.Context, router.Attempt) error {
			record("guard")
			return nil
		}
	}
	limiting := func() router.Decorator {
		inner := e.limiter.Decorator()
		return func(ctx context.Context, at router.Attempt) error {
			record("limiter")
			return inner(ctx, at)
		}
	}
	var r *router.Router
	app := fx.New(
		fx.NopLogger,
		provider.Module,
		router.Module,
		fx.Supply(testutil.Settings("a")),
		fx.Provide(func() provider.CredentialResolver { return &testutil.Resolver{} }),
		provider.AsProvider(func() *testutil.Fake { return a }),
		router.AsDecorator(guard),
		router.AsDecorator(limiting),
		fx.Populate(&r),
	)
	require.NoError(t, app.Err())

	res, err := r.Route(context.Background(), webQuery)

	require.NoError(t, err)
	assert.Equal(t, "a", res.ServedBy)
	assert.Equal(t, 2, a.Calls(), "the provider is called again after HTTP 429")
	assert.Equal(t, []string{"guard", "limiter", "guard", "limiter"}, events,
		"both decorators run before the first attempt and again before the retry, in registration order")
	assert.Equal(t, 2, countsOf(t, e.tracker, "s-main", "a").RequestsToday, "two evaluations, two admitted requests")
}

func TestRouter_RetryAfter429ConsumesSecondQuotaUnit(t *testing.T) {
	t.Run("quota left for the retry", func(t *testing.T) {
		e := newEnv(t, map[string]ratelimit.Limit{"a": {Rate: 100, Interval: time.Minute, Quota: 5}})
		a := flaky("a")
		r := routerOver(t, []*testutil.Fake{a}, e.limiter.Decorator())

		res, err := r.Route(context.Background(), webQuery)

		require.NoError(t, err)
		assert.Equal(t, "a", res.ServedBy)
		assert.Equal(t, 2, countsOf(t, e.tracker, "s-main", "a").RequestsToday, "the retry consumes a second unit")
		assert.Equal(t, 2, storedTotal(t, e.store.DB(), "a"))
	})
	t.Run("quota used up by the first attempt", func(t *testing.T) {
		e := newEnv(t, map[string]ratelimit.Limit{"a": {Rate: 100, Interval: time.Minute, Quota: 1}})
		a := flaky("a")
		b := testutil.NewFake("b", provider.ClassWeb)
		r := routerOver(t, []*testutil.Fake{a, b}, e.limiter.Decorator())

		res, err := r.Route(context.Background(), webQuery)

		require.NoError(t, err)
		assert.Equal(t, "b", res.ServedBy, "the retry is rejected by the quota and the next provider serves")
		assert.Equal(t, 1, a.Calls(), "the provider is not called for the retry")
		row := countsOf(t, e.tracker, "s-main", "a")
		assert.Equal(t, 1, row.RequestsToday)
		require.NotNil(t, row.LastFailure)
		assert.Equal(t, ratelimit.ReasonQuota, row.LastFailure.Reason)
	})
}
