package router_test

import (
	"context"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: cancelDuringCall returns a provider double that cancels the request while the call is in flight.
// RU: cancelDuringCall возвращает двойник провайдера, отменяющий запрос во время вызова.
func cancelDuringCall(id string, cancel context.CancelFunc) *testutil.Fake {
	return testutil.NewFake(id, provider.ClassWeb).Do(func(ctx context.Context, _ provider.Query) (provider.Response, error) {
		cancel()
		<-ctx.Done()
		return provider.Response{}, ctx.Err()
	})
}

// EN: A request cancelled during the provider call is reported to the observer as a called, cancelled attempt, and the call
// EN: ends with the cancellation.
// RU: Запрос, отмененный во время вызова провайдера, сообщается наблюдателю как вызванная отмененная попытка, а вызов
// RU: завершается отменой.
func TestRoute_ObserverSeesCancelledCall(t *testing.T) {
	ctx, cancel := context.WithCancel(testCtx(t))
	defer cancel()
	a := cancelDuringCall("a", cancel)
	b := testutil.NewFake("b", provider.ClassWeb)
	log := &observerLog{}
	r, _ := newRouter(t, asProviders(a, b), router.WithObservers(log.observer("o", nil)))

	_, err := r.Route(ctx, webQuery)

	require.ErrorIs(t, err, context.Canceled)
	calls := log.all()
	require.Len(t, calls, 1, "one attempt, one observer call; the next provider is not tried")
	assert.Equal(t, "a", calls[0].Attempt.Provider.ID)
	assert.Equal(t, router.Outcome{Reason: "cancelled", Called: true}, calls[0].Outcome)
	assert.Equal(t, 0, b.Calls())
}

// EN: When the observer fails on a cancelled attempt, the returned error holds both the cancellation and the observer error.
// RU: Когда наблюдатель завершается ошибкой на отмененной попытке, возвращенная ошибка содержит и отмену, и ошибку
// RU: наблюдателя.
func TestRoute_ObserverErrorIsJoinedWithCancellation(t *testing.T) {
	ctx, cancel := context.WithCancel(testCtx(t))
	defer cancel()
	a := cancelDuringCall("a", cancel)
	errAudit := errors.New("audit write failed")
	log := &observerLog{}
	r, _ := newRouter(t, asProviders(a), router.WithObservers(log.observer("o", errAudit)))

	_, err := r.Route(ctx, webQuery)

	require.Error(t, err)
	assert.ErrorIs(t, err, context.Canceled, "the call error is kept")
	assert.ErrorIs(t, err, errAudit, "the observer error is kept")
	assert.Len(t, log.all(), 1)
}
