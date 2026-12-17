package backends_test

import (
	"context"
	"net/http"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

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

// EN: routeWithFallback routes a web query over SearXNG followed by a working fallback provider.
// RU: routeWithFallback маршрутизирует веб-запрос через SearXNG, за которым следует рабочий резервный провайдер.
func routeWithFallback(t *testing.T, p *backends.SearXNG) (router.Result, *testutil.Fake, *sleepRecorder) {
	t.Helper()
	fallback := testutil.NewFake("fallback", provider.ClassWeb).Do(testutil.Succeed("fallback", 2))
	reg, settings := testutil.NewRegistry(t, p, fallback)
	rec := &sleepRecorder{}
	r := router.New(reg, settings, router.WithClock(testutil.FixedClock()), router.WithSleep(rec.sleep))

	res, err := r.Route(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q", Limit: 3})

	require.NoError(t, err)
	return res, fallback, rec
}

// EN: A rate-limited SearXNG is retried once after Retry-After, then the router falls back and records rate-limited.
// RU: SearXNG с ограничением частоты повторяется один раз после Retry-After, затем маршрутизатор переходит к резервному и фиксирует rate-limited.
func TestRoute_SearXNG429FallsBackAndRecordsRateLimited(t *testing.T) {
	var hits atomic.Int32
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		hits.Add(1)
		w.Header().Set("Retry-After", "2")
		w.WriteHeader(http.StatusTooManyRequests)
	}))

	res, fallback, _ := routeWithFallback(t, newProvider(t, srv.URL))

	assert.Equal(t, "fallback", res.ServedBy)
	assert.Equal(t, []router.Failure{{Provider: "searxng", Reason: router.ReasonRateLimited}}, res.Failures)
	assert.EqualValues(t, 2, hits.Load(), "first attempt and one retry")
	assert.Equal(t, 1, fallback.Calls())
}

// EN: The router waits for the Retry-After delay of SearXNG before the retry.
// RU: Маршрутизатор ждет задержку Retry-After от SearXNG перед повтором.
func TestRoute_SearXNGRetryAfterHonoured(t *testing.T) {
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Retry-After", "3")
		w.WriteHeader(http.StatusTooManyRequests)
	}))

	_, _, rec := routeWithFallback(t, newProvider(t, srv.URL))

	assert.Equal(t, []time.Duration{3 * time.Second}, rec.recorded())
}

// EN: An unreachable SearXNG makes the router fall back and record the error reason.
// RU: Недоступный SearXNG заставляет маршрутизатор перейти к резервному и зафиксировать причину error.
func TestRoute_SearXNGUnreachableFallsBackAndRecordsError(t *testing.T) {
	res, fallback, _ := routeWithFallback(t, newProvider(t, closedURL(t)))

	assert.Equal(t, "fallback", res.ServedBy)
	assert.Equal(t, []router.Failure{{Provider: "searxng", Reason: router.ReasonError}}, res.Failures)
	assert.Equal(t, 1, fallback.Calls())
}

// EN: An empty SearXNG answer makes the router fall back and record the empty reason.
// RU: Пустой ответ SearXNG заставляет маршрутизатор перейти к резервному и зафиксировать причину empty.
func TestRoute_SearXNGEmptyRecordsEmpty(t *testing.T) {
	srv := newServer(t, serveJSON(fixture(t, "search_empty.json")))

	res, _, _ := routeWithFallback(t, newProvider(t, srv.URL))

	assert.Equal(t, "fallback", res.ServedBy)
	assert.Equal(t, []router.Failure{{Provider: "searxng", Reason: router.ReasonEmpty}}, res.Failures)
}

// EN: A working SearXNG serves the query through the router with its own provider id and no failures.
// RU: Рабочий SearXNG обслуживает запрос через маршрутизатор со своим id провайдера и без сбоев.
func TestRoute_SearXNGServesWhenHealthy(t *testing.T) {
	srv := newServer(t, serveJSON(fixture(t, "search_success.json")))

	res, fallback, _ := routeWithFallback(t, newProvider(t, srv.URL))

	assert.Equal(t, "searxng", res.ServedBy)
	assert.Empty(t, res.Failures)
	require.Len(t, res.Items, 3)
	assert.Equal(t, "https://go.dev/blog/context", res.Items[0].URL)
	assert.Equal(t, 0, fallback.Calls())
}
