package router_test

import (
	"context"
	"sync"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: baseOptions builds the router graph with one provider.
// RU: baseOptions строит граф маршрутизатора с одним провайдером.
func baseOptions() []fx.Option {
	return []fx.Option{
		fx.NopLogger,
		provider.Module,
		router.Module,
		fx.Supply(testutil.Settings("a")),
		fx.Provide(func() provider.CredentialResolver { return &testutil.Resolver{} }),
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("a", provider.ClassWeb) }),
	}
}

func TestRouter_ObserversFromFxGroupKeepRegistrationOrder(t *testing.T) {
	const observers = 6
	for run := range 10 {
		var mu sync.Mutex
		var order []int
		options := baseOptions()
		for i := range observers {
			options = append(options, router.AsObserver(func() router.Observer {
				return func(context.Context, router.Attempt, router.Outcome) error {
					mu.Lock()
					defer mu.Unlock()
					order = append(order, i)
					return nil
				}
			}))
		}
		var r *router.Router
		options = append(options, fx.Populate(&r))
		app := fx.New(options...)
		require.NoError(t, app.Err(), "run %d", run)

		res, err := r.Route(context.Background(), webQuery)

		require.NoError(t, err, "run %d", run)
		assert.Equal(t, "a", res.ServedBy, "run %d", run)
		assert.Equal(t, []int{0, 1, 2, 3, 4, 5}, order, "run %d: observers run in the order they were registered", run)
	}
	assert.Equal(t, "clodus.research.observers", router.ObserversGroup)
}

func TestAsObserver_NilObserverFailsBuild(t *testing.T) {
	var r *router.Router
	options := append(baseOptions(),
		router.AsObserver(func() router.Observer { return nil }),
		fx.Populate(&r),
	)

	app := fx.New(options...)

	require.Error(t, app.Err(), "a nil observer must not be accepted")
	assert.ErrorIs(t, app.Err(), router.ErrInvalidObserver)
}

func TestAsObserver_InvalidConstructorFails(t *testing.T) {
	t.Run("constructor returns another type", func(t *testing.T) {
		app := fx.New(append(baseOptions(), router.AsObserver(func() int { return 1 }))...)

		require.Error(t, app.Err())
		assert.ErrorIs(t, app.Err(), router.ErrInvalidObserver)
	})
	t.Run("not a function", func(t *testing.T) {
		app := fx.New(append(baseOptions(), router.AsObserver("not a constructor"))...)

		require.Error(t, app.Err())
		assert.ErrorIs(t, app.Err(), router.ErrInvalidObserver)
	})
	t.Run("constructor error is returned", func(t *testing.T) {
		var r *router.Router
		app := fx.New(append(baseOptions(),
			router.AsObserver(func() (router.Observer, error) { return nil, assert.AnError }),
			fx.Populate(&r))...)

		require.Error(t, app.Err())
		assert.ErrorIs(t, app.Err(), assert.AnError)
	})
}
