package router_test

import (
	"context"
	"fmt"
	"sync"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

func TestRouter_DecoratorsFromFxGroupKeepRegistrationOrder(t *testing.T) {
	const decorators = 6
	for run := range 10 {
		t.Run(fmt.Sprintf("run %d", run), func(t *testing.T) {
			var mu sync.Mutex
			var order []int
			options := []fx.Option{
				fx.NopLogger,
				provider.Module,
				router.Module,
				fx.Supply(testutil.Settings("a")),
				fx.Provide(func() provider.CredentialResolver { return &testutil.Resolver{} }),
				provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("a", provider.ClassWeb) }),
			}
			for i := range decorators {
				options = append(options, router.AsDecorator(func() router.Decorator {
					return func(context.Context, router.Attempt) error {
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
			require.NoError(t, app.Err())

			res, err := r.Route(context.Background(), webQuery)

			require.NoError(t, err)
			assert.Equal(t, "a", res.ServedBy)
			assert.Equal(t, []int{0, 1, 2, 3, 4, 5}, order, "decorators run in the order they were registered")
			assert.Equal(t, "clodus.research.decorators", router.DecoratorsGroup)
		})
	}
}
