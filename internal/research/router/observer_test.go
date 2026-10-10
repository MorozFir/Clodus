package router_test

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: observed is one call of a recording observer.
// RU: observed - один вызов записывающего наблюдателя.
type observed struct {
	Name    string
	Attempt router.Attempt
	Outcome router.Outcome
}

// EN: observerLog collects the calls of the observers created from it, in call order.
// RU: observerLog собирает вызовы созданных из него наблюдателей в порядке вызова.
type observerLog struct {
	mu    sync.Mutex
	calls []observed
}

// EN: observer returns an observer that records its calls under the name and returns err.
// RU: observer возвращает наблюдателя, записывающего свои вызовы под именем name и возвращающего err.
func (l *observerLog) observer(name string, err error) router.Observer {
	return func(_ context.Context, a router.Attempt, o router.Outcome) error {
		l.mu.Lock()
		defer l.mu.Unlock()
		l.calls = append(l.calls, observed{Name: name, Attempt: a, Outcome: o})
		return err
	}
}

func (l *observerLog) all() []observed {
	l.mu.Lock()
	defer l.mu.Unlock()
	return append([]observed(nil), l.calls...)
}

func perCall(f *testutil.Fake, usd float64) *testutil.Fake {
	return f.Describe(func(d *provider.Descriptor) {
		d.Cost = provider.CostModel{Kind: provider.CostPerCall, PerCallUSD: usd}
	})
}

func TestRoute_ObserverSeesServedAttempt(t *testing.T) {
	a := perCall(testutil.NewFake("a", provider.ClassWeb), 0.002)
	log := &observerLog{}
	r, _ := newRouter(t, asProviders(a), router.WithObservers(log.observer("o", nil)))

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.Equal(t, "a", res.ServedBy)
	calls := log.all()
	require.Len(t, calls, 1, "one attempt, one observer call")
	assert.Equal(t, "a", calls[0].Attempt.Provider.ID)
	assert.Equal(t, webQuery, calls[0].Attempt.Query)
	assert.Equal(t, router.Outcome{Reason: "", Called: true, Cost: router.Cost{Amount: 0.002, Currency: "USD"}}, calls[0].Outcome,
		"a served attempt has an empty reason and the estimated cost")
}

func TestRoute_ObserverSeesFailedAttemptWithReason(t *testing.T) {
	a := perCall(testutil.NewFake("a", provider.ClassWeb), 0.01).Do(testutil.Fail(errors.New("down")))
	b := testutil.NewFake("b", provider.ClassWeb)
	log := &observerLog{}
	r, _ := newRouter(t, asProviders(a, b), router.WithObservers(log.observer("o", nil)))

	_, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	calls := log.all()
	require.Len(t, calls, 2)
	assert.Equal(t, "a", calls[0].Attempt.Provider.ID)
	assert.Equal(t, router.Outcome{Reason: router.ReasonError, Called: true}, calls[0].Outcome, "a failed attempt has the reason and no cost")
	assert.Equal(t, "b", calls[1].Attempt.Provider.ID)
	assert.Equal(t, "", calls[1].Outcome.Reason)
	assert.True(t, calls[1].Outcome.Called)
}

func TestRoute_ObserverSeesRejectedAttemptNotCalled(t *testing.T) {
	a := perCall(testutil.NewFake("a", provider.ClassWeb), 0.01)
	b := testutil.NewFake("b", provider.ClassWeb)
	log := &observerLog{}
	r, _ := newRouter(t, asProviders(a, b),
		router.WithDecorators(rejectProviders(map[string]error{"a": reasonError{reason: "local-only"}})),
		router.WithObservers(log.observer("o", nil)))

	_, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	calls := log.all()
	require.Len(t, calls, 2)
	assert.Equal(t, router.Outcome{Reason: "local-only", Called: false}, calls[0].Outcome,
		"a rejected attempt carries the decorator reason, Called is false and the cost is zero")
	assert.Equal(t, 0, a.Calls())
	assert.True(t, calls[1].Outcome.Called)
}

func TestRoute_ObserverSeesRetryAsSeparateAttempt(t *testing.T) {
	var mu sync.Mutex
	calls := 0
	a := perCall(testutil.NewFake("a", provider.ClassWeb), 0.003).Do(func(ctx context.Context, q provider.Query) (provider.Response, error) {
		mu.Lock()
		calls++
		n := calls
		mu.Unlock()
		if n == 1 {
			return provider.Response{}, &provider.RateLimitError{RetryAfter: time.Second}
		}
		return testutil.Succeed("a", 1)(ctx, q)
	})
	log := &observerLog{}
	r, sleeps := newRouter(t, asProviders(a), router.WithObservers(log.observer("o", nil)))

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.Equal(t, "a", res.ServedBy)
	assert.Len(t, sleeps.recorded(), 1, "one wait before the retry")
	seen := log.all()
	require.Len(t, seen, 2, "the retry is observed separately")
	assert.Equal(t, router.Outcome{Reason: router.ReasonRateLimited, Called: true}, seen[0].Outcome)
	assert.Equal(t, router.Outcome{Called: true, Cost: router.Cost{Amount: 0.003, Currency: "USD"}}, seen[1].Outcome)
}

func TestRoute_ObserversRunInRegistrationOrder(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb).Do(testutil.Fail(errors.New("down")))
	b := testutil.NewFake("b", provider.ClassWeb)
	log := &observerLog{}
	r, _ := newRouter(t, asProviders(a, b),
		router.WithObservers(log.observer("first", nil), log.observer("second", nil)),
		router.WithObservers(log.observer("third", nil)))

	_, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	var order []string
	for _, c := range log.all() {
		order = append(order, c.Attempt.Provider.ID+":"+c.Name)
	}
	assert.Equal(t, []string{"a:first", "a:second", "a:third", "b:first", "b:second", "b:third"}, order,
		"every observer runs once per attempt, in registration order")
}

func TestRoute_ObserverErrorFailsCall(t *testing.T) {
	errAudit := errors.New("audit write failed")
	a := testutil.NewFake("a", provider.ClassWeb).Do(testutil.Fail(errors.New("down")))
	b := testutil.NewFake("b", provider.ClassWeb)
	log := &observerLog{}
	r, _ := newRouter(t, asProviders(a, b),
		router.WithObservers(log.observer("failing", errAudit)))

	_, err := r.Route(testCtx(t), webQuery)

	require.ErrorIs(t, err, errAudit, "the call fails with the observer error")
	assert.Equal(t, 0, b.Calls(), "no further attempt after an observer error")
	assert.Equal(t, 1, a.Calls())
}

func TestRoute_ObserverErrorOnServedAttemptFailsCall(t *testing.T) {
	errAudit := errors.New("audit write failed")
	a := testutil.NewFake("a", provider.ClassWeb)
	r, _ := newRouter(t, asProviders(a), router.WithObservers((&observerLog{}).observer("failing", errAudit)))

	res, err := r.Route(testCtx(t), webQuery)

	require.ErrorIs(t, err, errAudit, "the external request has happened, the caller still gets an error instead of a result")
	assert.Empty(t, res.Items)
	assert.Equal(t, 1, a.Calls())
}
