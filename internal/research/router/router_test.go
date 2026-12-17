package router_test

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

var webQuery = provider.Query{Class: provider.ClassWeb, Text: "q", Limit: 3}

// EN: sleepRecorder replaces the retry wait: it records the requested delays and returns at once.
// RU: sleepRecorder заменяет ожидание перед повтором: записывает запрошенные задержки и возвращается сразу.
type sleepRecorder struct {
	mu        sync.Mutex
	durations []time.Duration
}

func (s *sleepRecorder) sleep(ctx context.Context, d time.Duration) error {
	s.mu.Lock()
	s.durations = append(s.durations, d)
	s.mu.Unlock()
	return ctx.Err()
}

func (s *sleepRecorder) recorded() []time.Duration {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]time.Duration(nil), s.durations...)
}

// EN: newRouter builds a router over the providers with a fixed clock and a recording sleep; extra options come last.
// RU: newRouter строит маршрутизатор над провайдерами с фиксированными часами и записывающим ожиданием; дополнительные опции идут последними.
func newRouter(t *testing.T, providers []provider.Provider, opts ...router.Option) (*router.Router, *sleepRecorder) {
	t.Helper()
	reg, settings := testutil.NewRegistry(t, providers...)
	rec := &sleepRecorder{}
	all := append([]router.Option{router.WithClock(testutil.FixedClock()), router.WithSleep(rec.sleep)}, opts...)
	return router.New(reg, settings, all...), rec
}

func testCtx(t *testing.T) context.Context {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	t.Cleanup(cancel)
	return ctx
}

func asProviders(fakes ...*testutil.Fake) []provider.Provider {
	out := make([]provider.Provider, 0, len(fakes))
	for _, f := range fakes {
		out = append(out, f)
	}
	return out
}

func failures(pairs ...string) []router.Failure {
	out := make([]router.Failure, 0, len(pairs)/2)
	for i := 0; i+1 < len(pairs); i += 2 {
		out = append(out, router.Failure{Provider: pairs[i], Reason: pairs[i+1]})
	}
	return out
}

func TestRoute_FirstEnabledProviderServes(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb)
	b := testutil.NewFake("b", provider.ClassWeb)
	r, _ := newRouter(t, asProviders(a, b))

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.Equal(t, "a", res.ServedBy)
	assert.Empty(t, res.Failures)
	require.Len(t, res.Items, 2)
	assert.Equal(t, 0, b.Calls(), "the second provider is not called")
	require.Equal(t, 1, a.Calls())
	assert.Equal(t, webQuery, a.Queries()[0], "the provider receives the query as given")
}

func TestRoute_ItemsCarryProviderIDAndRetrievalTime(t *testing.T) {
	earlier := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	a := testutil.NewFake("a", provider.ClassWeb).Do(func(context.Context, provider.Query) (provider.Response, error) {
		return provider.Response{Items: []provider.Item{
			{URL: "https://a.example.test/1", Title: "t1", Snippet: "s1"},
			{URL: "https://a.example.test/2", Title: "t2", Snippet: "s2", Provider: "someone-else", RetrievedAt: earlier},
		}}, nil
	})
	r, _ := newRouter(t, asProviders(a))

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	require.Len(t, res.Items, 2)
	assert.Equal(t, "a", res.Items[0].Provider)
	assert.Equal(t, testutil.FixedNow, res.Items[0].RetrievedAt, "the router clock stamps items without a time")
	assert.Equal(t, "a", res.Items[1].Provider, "the serving provider id replaces the item value")
	assert.Equal(t, earlier, res.Items[1].RetrievedAt, "a time set by the provider is kept")
	assert.Equal(t, "https://a.example.test/1", res.Items[0].URL)
	assert.Equal(t, "t2", res.Items[1].Title)
	assert.Equal(t, "s2", res.Items[1].Snippet)
}

func TestRoute_DefaultClockStampsItems(t *testing.T) {
	reg, settings := testutil.NewRegistry(t, testutil.NewFake("a", provider.ClassWeb))
	r := router.New(reg, settings)
	before := time.Now()

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	require.NotEmpty(t, res.Items)
	assert.WithinDuration(t, before, res.Items[0].RetrievedAt, 5*time.Second)
}

func TestRoute_CostIsPerCallPriceOfServingProvider(t *testing.T) {
	tests := []struct {
		name       string
		descriptor func(*provider.Descriptor)
		want       router.Cost
	}{
		{
			name: "per-call provider",
			descriptor: func(d *provider.Descriptor) {
				d.Cost = provider.CostModel{Kind: provider.CostPerCall, PerCallUSD: 0.004}
			},
			want: router.Cost{Amount: 0.004, Currency: "USD"},
		},
		{
			name:       "free provider",
			descriptor: func(*provider.Descriptor) {},
			want:       router.Cost{},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			failing := testutil.NewFake("a", provider.ClassWeb).Do(testutil.Fail(errors.New("down")))
			serving := testutil.NewFake("b", provider.ClassWeb).Describe(tt.descriptor)
			r, _ := newRouter(t, asProviders(failing, serving))

			res, err := r.Route(testCtx(t), webQuery)

			require.NoError(t, err)
			assert.Equal(t, "b", res.ServedBy)
			assert.InDelta(t, tt.want.Amount, res.Cost.Amount, 1e-12, "failed attempts add nothing")
			if tt.want.Amount > 0 {
				assert.Equal(t, tt.want.Currency, res.Cost.Currency)
			}
		})
	}
}

func TestRoute_FallsBackOnProviderFailure(t *testing.T) {
	tests := []struct {
		name       string
		handler    testutil.Handler
		wantReason string
		wantCalls  int
	}{
		{"error", testutil.Fail(errors.New("upstream failed at /srv/app/client.go:12 token=abc123")), router.ReasonError, 1},
		{"wrapped error", testutil.Fail(fmt.Errorf("search: %w", errors.New("boom"))), router.ReasonError, 1},
		{"quota exhausted", testutil.Fail(fmt.Errorf("plan: %w", provider.ErrQuotaExhausted)), router.ReasonQuotaExhausted, 1},
		{"empty result", testutil.Empty(), router.ReasonEmpty, 1},
		{"rate limited without delay is retried once", testutil.Fail(provider.ErrRateLimited), router.ReasonRateLimited, 2},
		{"rate limited with delay is retried once", testutil.Fail(&provider.RateLimitError{RetryAfter: time.Second}), router.ReasonRateLimited, 2},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := testutil.NewFake("a", provider.ClassWeb).Do(tt.handler)
			b := testutil.NewFake("b", provider.ClassWeb)
			r, _ := newRouter(t, asProviders(a, b))

			res, err := r.Route(testCtx(t), webQuery)

			require.NoError(t, err)
			assert.Equal(t, "b", res.ServedBy)
			assert.Equal(t, failures("a", tt.wantReason), res.Failures)
			assert.Equal(t, tt.wantCalls, a.Calls())
			assert.Equal(t, 1, b.Calls())
			assert.NotEmpty(t, res.Items)
		})
	}
}

func TestRoute_FallsBackOnTimeout(t *testing.T) {
	tests := []struct {
		name    string
		handler testutil.Handler
	}{
		{"context error", testutil.Block()},
		{"wrapped context error", func(ctx context.Context, _ provider.Query) (provider.Response, error) {
			<-ctx.Done()
			return provider.Response{}, fmt.Errorf("search failed: %w", ctx.Err())
		}},
		{"transport error wrapping the deadline", func(ctx context.Context, _ provider.Query) (provider.Response, error) {
			<-ctx.Done()
			return provider.Response{}, &url.Error{Op: "Get", URL: "https://a.example.test", Err: ctx.Err()}
		}},
		{"error returned after the deadline passed", func(ctx context.Context, _ provider.Query) (provider.Response, error) {
			<-ctx.Done()
			return provider.Response{}, errors.New("connection reset")
		}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := testutil.NewFake("a", provider.ClassWeb).Do(tt.handler)
			b := testutil.NewFake("b", provider.ClassWeb)
			r, _ := newRouter(t, asProviders(a, b), router.WithTimeout(30*time.Millisecond))

			res, err := r.Route(testCtx(t), webQuery)

			require.NoError(t, err)
			assert.Equal(t, "b", res.ServedBy)
			assert.Equal(t, failures("a", router.ReasonTimeout), res.Failures)
		})
	}
}

func TestRoute_TimeoutComesFromSettings(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb).Do(testutil.Block())
	b := testutil.NewFake("b", provider.ClassWeb)
	reg, settings := testutil.NewRegistry(t, a, b)
	settings.TimeoutSeconds = 1
	r := router.New(reg, settings, router.WithClock(testutil.FixedClock()))
	started := time.Now()

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.Equal(t, failures("a", router.ReasonTimeout), res.Failures)
	elapsed := time.Since(started)
	assert.GreaterOrEqual(t, elapsed, 900*time.Millisecond, "the attempt lasts for the configured timeout")
	assert.Less(t, elapsed, 4*time.Second)
}

// EN: A provider with a longer minimum attempt timeout finishes after the configured timeout has passed.
// RU: Провайдер с большим минимальным таймаутом попытки завершается после истечения настроенного таймаута.
func TestRoute_MinAttemptTimeoutExtendsAttempt(t *testing.T) {
	slow := testutil.NewFake("a", provider.ClassDocs).
		Describe(func(d *provider.Descriptor) { d.MinAttemptTimeout = 5 * time.Second }).
		Do(func(ctx context.Context, _ provider.Query) (provider.Response, error) {
			select {
			case <-time.After(60 * time.Millisecond):
				return provider.Response{Items: []provider.Item{{URL: "https://example.test/a", Title: "a"}}}, nil
			case <-ctx.Done():
				return provider.Response{}, ctx.Err()
			}
		})
	r, _ := newRouter(t, asProviders(slow), router.WithTimeout(10*time.Millisecond))

	res, err := r.Route(context.Background(), provider.Query{Class: provider.ClassDocs, Text: "q"})

	require.NoError(t, err)
	assert.Equal(t, "a", res.ServedBy)
}

func TestRoute_ProviderContextCancelledOnTimeout(t *testing.T) {
	var deadlineSet, doneFired atomic.Bool
	var secondErr atomic.Value
	a := testutil.NewFake("a", provider.ClassWeb).Do(func(ctx context.Context, _ provider.Query) (provider.Response, error) {
		_, ok := ctx.Deadline()
		deadlineSet.Store(ok)
		<-ctx.Done()
		doneFired.Store(true)
		return provider.Response{}, ctx.Err()
	})
	b := testutil.NewFake("b", provider.ClassWeb).Do(func(ctx context.Context, q provider.Query) (provider.Response, error) {
		secondErr.Store(fmt.Sprint(ctx.Err()))
		return testutil.Succeed("b", 1)(ctx, q)
	})
	r, _ := newRouter(t, asProviders(a, b), router.WithTimeout(30*time.Millisecond))

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.True(t, deadlineSet.Load(), "the attempt context carries a deadline")
	assert.True(t, doneFired.Load(), "the attempt context is cancelled when the timeout passes")
	assert.Equal(t, "<nil>", secondErr.Load(), "the next provider gets a fresh context")
	assert.Equal(t, "b", res.ServedBy)
	assert.Equal(t, failures("a", router.ReasonTimeout), res.Failures)
}

func TestRoute_RateLimitedRetriesOnceThenFallsBack(t *testing.T) {
	tests := []struct {
		name       string
		retryAfter time.Duration
		wantSleep  time.Duration
	}{
		{"delay is honoured", 2 * time.Second, 2 * time.Second},
		{"delay is capped at five seconds", 30 * time.Second, 5 * time.Second},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := testutil.NewFake("a", provider.ClassWeb).Do(testutil.Fail(&provider.RateLimitError{RetryAfter: tt.retryAfter}))
			b := testutil.NewFake("b", provider.ClassWeb)
			r, sleeps := newRouter(t, asProviders(a, b))

			res, err := r.Route(testCtx(t), webQuery)

			require.NoError(t, err)
			assert.Equal(t, "b", res.ServedBy)
			assert.Equal(t, failures("a", router.ReasonRateLimited), res.Failures)
			assert.Equal(t, 2, a.Calls(), "one retry, not more")
			assert.Equal(t, []time.Duration{tt.wantSleep}, sleeps.recorded())
		})
	}
}

func TestRoute_RateLimitedRecoversAfterRetry(t *testing.T) {
	var calls atomic.Int32
	a := testutil.NewFake("a", provider.ClassWeb).Do(func(ctx context.Context, q provider.Query) (provider.Response, error) {
		if calls.Add(1) == 1 {
			return provider.Response{}, &provider.RateLimitError{RetryAfter: time.Second}
		}
		return testutil.Succeed("a", 1)(ctx, q)
	})
	b := testutil.NewFake("b", provider.ClassWeb)
	r, sleeps := newRouter(t, asProviders(a, b))

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.Equal(t, "a", res.ServedBy)
	assert.Empty(t, res.Failures)
	assert.Equal(t, 2, a.Calls())
	assert.Equal(t, 0, b.Calls())
	assert.Equal(t, []time.Duration{time.Second}, sleeps.recorded())
}

func TestRoute_DefaultSleepWaitsForRetryAfter(t *testing.T) {
	var calls atomic.Int32
	a := testutil.NewFake("a", provider.ClassWeb).Do(func(ctx context.Context, q provider.Query) (provider.Response, error) {
		if calls.Add(1) == 1 {
			return provider.Response{}, &provider.RateLimitError{RetryAfter: 80 * time.Millisecond}
		}
		return testutil.Succeed("a", 1)(ctx, q)
	})
	reg, settings := testutil.NewRegistry(t, a)
	r := router.New(reg, settings)
	started := time.Now()

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.Equal(t, "a", res.ServedBy)
	assert.GreaterOrEqual(t, time.Since(started), 70*time.Millisecond)
}

func TestRoute_DefaultSleepEndsWithParentContext(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb).Do(testutil.Fail(&provider.RateLimitError{RetryAfter: 3 * time.Second}))
	b := testutil.NewFake("b", provider.ClassWeb)
	reg, settings := testutil.NewRegistry(t, a, b)
	r := router.New(reg, settings)
	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()
	started := time.Now()

	_, err := r.Route(ctx, webQuery)

	require.ErrorIs(t, err, context.DeadlineExceeded)
	assert.Less(t, time.Since(started), 2*time.Second)
	assert.Equal(t, 0, b.Calls())
}

func TestRoute_CancelledDuringRetryWaitStopsWithoutFallback(t *testing.T) {
	ctx, cancel := context.WithCancel(testCtx(t))
	a := testutil.NewFake("a", provider.ClassWeb).Do(testutil.Fail(&provider.RateLimitError{RetryAfter: time.Second}))
	b := testutil.NewFake("b", provider.ClassWeb)
	cancellingSleep := func(ctx context.Context, _ time.Duration) error {
		cancel()
		return ctx.Err()
	}
	r, _ := newRouter(t, asProviders(a, b), router.WithSleep(cancellingSleep))

	_, err := r.Route(ctx, webQuery)

	require.ErrorIs(t, err, context.Canceled)
	assert.Equal(t, 1, a.Calls())
	assert.Equal(t, 0, b.Calls())
}

func TestRoute_ParentCancellationStopsWithoutFallback(t *testing.T) {
	tests := []struct {
		name  string
		after func(ctx context.Context) error
	}{
		{"provider returns the context error", func(ctx context.Context) error { return ctx.Err() }},
		{"provider returns an unrelated error", func(context.Context) error { return errors.New("connection reset") }},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			ctx, cancel := context.WithCancel(testCtx(t))
			a := testutil.NewFake("a", provider.ClassWeb).Do(func(ctx context.Context, _ provider.Query) (provider.Response, error) {
				cancel()
				<-ctx.Done()
				return provider.Response{}, tt.after(ctx)
			})
			b := testutil.NewFake("b", provider.ClassWeb)
			r, _ := newRouter(t, asProviders(a, b))

			_, err := r.Route(ctx, webQuery)

			require.ErrorIs(t, err, context.Canceled)
			assert.NotErrorIs(t, err, router.ErrAllFailed)
			assert.Equal(t, 0, b.Calls(), "no further attempt after the parent context ended")
		})
	}
}

func TestRoute_AlreadyCancelledContextCallsNoProvider(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb)
	r, _ := newRouter(t, asProviders(a))
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	_, err := r.Route(ctx, webQuery)

	require.ErrorIs(t, err, context.Canceled)
	assert.Equal(t, 0, a.Calls())
}

func TestRoute_AllFailedListsEachProviderAndReason(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb).Do(testutil.Fail(errors.New("dial tcp 10.0.0.7:443 at /srv/app/client.go:77 key=sk-secret")))
	b := testutil.NewFake("b", provider.ClassWeb).Do(testutil.Empty())
	c := testutil.NewFake("c", provider.ClassWeb).Do(testutil.Fail(provider.ErrQuotaExhausted))
	r, _ := newRouter(t, asProviders(a, b, c))

	res, err := r.Route(testCtx(t), webQuery)

	require.ErrorIs(t, err, router.ErrAllFailed)
	var all *router.AllFailedError
	require.ErrorAs(t, err, &all)
	assert.Equal(t, failures("a", "error", "b", "empty", "c", "quota-exhausted"), all.Failures)
	text := err.Error()
	for _, want := range []string{"a", "error", "b", "empty", "c", "quota-exhausted"} {
		assert.Contains(t, text, want)
	}
	for _, leaked := range []string{"10.0.0.7", "client.go", "sk-secret", "/srv"} {
		assert.NotContains(t, text, leaked, "provider error text stays out of the message")
	}
	assert.Empty(t, res.ServedBy)
	assert.Empty(t, res.Items)
}

func TestRoute_NoProviderForClass(t *testing.T) {
	webOnly := testutil.NewFake("a", provider.ClassWeb)
	r, _ := newRouter(t, asProviders(webOnly))

	_, err := r.Route(testCtx(t), provider.Query{Class: provider.ClassDocs, Text: "q"})

	require.ErrorIs(t, err, router.ErrNoProvider)
	assert.Contains(t, err.Error(), "docs")
	assert.Equal(t, 0, webOnly.Calls())
}

func TestRoute_NoProviderWhenNothingIsSelected(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb)
	_, settings := testutil.NewRegistry(t, a)
	settings.Providers = nil
	reg, err := provider.NewStaticRegistry(context.Background(), asProviders(a), settings, &testutil.Resolver{})
	require.NoError(t, err)
	r := router.New(reg, settings)

	_, err = r.Route(testCtx(t), webQuery)

	require.ErrorIs(t, err, router.ErrNoProvider)
	assert.Contains(t, err.Error(), "web")
}

func TestRoute_DecoratorsRunInRegistrationOrderBeforeEachAttempt(t *testing.T) {
	var mu sync.Mutex
	var events []string
	record := func(s string) {
		mu.Lock()
		defer mu.Unlock()
		events = append(events, s)
	}
	decorator := func(name string) router.Decorator {
		return func(_ context.Context, a router.Attempt) error {
			record(name + ":" + a.Provider.ID + ":" + a.Query.Text)
			return nil
		}
	}
	a := testutil.NewFake("a", provider.ClassWeb).Do(func(context.Context, provider.Query) (provider.Response, error) {
		record("search:a")
		return provider.Response{}, errors.New("down")
	})
	b := testutil.NewFake("b", provider.ClassWeb).Do(func(ctx context.Context, q provider.Query) (provider.Response, error) {
		record("search:b")
		return testutil.Succeed("b", 1)(ctx, q)
	})
	r, _ := newRouter(t, asProviders(a, b), router.WithDecorators(decorator("guard"), decorator("budget")))

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.Equal(t, "b", res.ServedBy)
	assert.Equal(t, []string{
		"guard:a:q", "budget:a:q", "search:a",
		"guard:b:q", "budget:b:q", "search:b",
	}, events)
}

func TestRoute_DecoratorRejectionFallsBack(t *testing.T) {
	reject := func(_ context.Context, a router.Attempt) error {
		if a.Provider.ID == "a" {
			return errors.New("budget exceeded for /srv/app/budget.go")
		}
		return nil
	}
	a := testutil.NewFake("a", provider.ClassWeb)
	b := testutil.NewFake("b", provider.ClassWeb)
	r, _ := newRouter(t, asProviders(a, b), router.WithDecorators(reject))

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.Equal(t, "b", res.ServedBy)
	assert.Equal(t, failures("a", router.ReasonRejected), res.Failures)
	assert.Equal(t, 0, a.Calls(), "a rejected attempt never reaches the provider")
}

func TestRoute_RejectionOfEveryProviderIsAllFailed(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb)
	r, _ := newRouter(t, asProviders(a), router.WithDecorators(func(context.Context, router.Attempt) error {
		return errors.New("blocked")
	}))

	_, err := r.Route(testCtx(t), webQuery)

	var all *router.AllFailedError
	require.ErrorAs(t, err, &all)
	assert.Equal(t, failures("a", router.ReasonRejected), all.Failures)
	assert.Equal(t, 0, a.Calls())
}

func TestRoute_VersionIsIgnoredWithNoteByProviderWithoutSupport(t *testing.T) {
	docs := provider.Query{Class: provider.ClassDocs, Text: "routing", Library: "gin", Version: "1.9"}
	tests := []struct {
		name         string
		supports     bool
		query        provider.Query
		wantVersion  string
		wantNoteWith string
	}{
		{"provider without version support", false, docs, "", "version-ignored:a"},
		{"provider with version support", true, docs, "1.9", ""},
		{"no version requested", false, provider.Query{Class: provider.ClassDocs, Text: "routing"}, "", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := testutil.NewFake("a", provider.ClassDocs).Describe(func(d *provider.Descriptor) { d.SupportsVersions = tt.supports })
			r, _ := newRouter(t, asProviders(a))

			res, err := r.Route(testCtx(t), tt.query)

			require.NoError(t, err)
			require.Equal(t, 1, a.Calls())
			assert.Equal(t, tt.wantVersion, a.Queries()[0].Version)
			if tt.wantNoteWith == "" {
				for _, note := range res.Notes {
					assert.False(t, strings.HasPrefix(note, "version-ignored:"), note)
				}
				return
			}
			assert.Contains(t, res.Notes, tt.wantNoteWith)
		})
	}
}

func TestRoute_VersionNoteNamesTheServingProviderOnly(t *testing.T) {
	failing := testutil.NewFake("a", provider.ClassDocs).Do(testutil.Fail(errors.New("down")))
	aware := testutil.NewFake("b", provider.ClassDocs).Describe(func(d *provider.Descriptor) { d.SupportsVersions = true })
	r, _ := newRouter(t, asProviders(failing, aware))

	res, err := r.Route(testCtx(t), provider.Query{Class: provider.ClassDocs, Text: "routing", Library: "gin", Version: "1.9"})

	require.NoError(t, err)
	assert.Equal(t, "b", res.ServedBy)
	require.Equal(t, 1, aware.Calls())
	assert.Equal(t, "1.9", aware.Queries()[0].Version)
	assert.Equal(t, "gin", aware.Queries()[0].Library)
	assert.NotContains(t, res.Notes, "version-ignored:b")
	assert.NotContains(t, res.Notes, "version-ignored:a")
}

// EN: localProvider lives in this test file only; the router serves it without any change outside this package.
// RU: localProvider существует только в этом тестовом файле; маршрутизатор обслуживает его без изменений вне этого пакета.
type localProvider struct{}

func (localProvider) Descriptor() provider.Descriptor {
	return provider.Descriptor{ID: "only-in-test", Classes: []provider.Class{provider.ClassCode}, Cost: provider.CostModel{Kind: provider.CostFree}}
}

func (localProvider) Search(_ context.Context, q provider.Query) (provider.Response, error) {
	return provider.Response{Items: []provider.Item{{URL: "https://code.example.test/" + q.Text, Title: "local hit", Snippet: "found"}}}, nil
}

func TestRouter_ServesWithProviderRegisteredOnlyInTest(t *testing.T) {
	reg, err := provider.NewStaticRegistry(context.Background(), []provider.Provider{localProvider{}}, testutil.Settings("only-in-test"), &testutil.Resolver{})
	require.NoError(t, err)
	r := router.New(reg, testutil.Settings("only-in-test"))

	res, err := r.Route(testCtx(t), provider.Query{Class: provider.ClassCode, Text: "needle"})

	require.NoError(t, err)
	assert.Equal(t, "only-in-test", res.ServedBy)
	require.Len(t, res.Items, 1)
	assert.Equal(t, "https://code.example.test/needle", res.Items[0].URL)
	assert.Equal(t, "only-in-test", res.Items[0].Provider)
}
