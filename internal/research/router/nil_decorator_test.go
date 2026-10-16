package router_test

import (
	"context"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: A constructor that returns a nil Decorator (a disabled decorator) must not break routing: the application either
// EN: fails to build with an error that names the decorator, or the nil decorator is skipped and the query is served.
// RU: Конструктор, возвращающий nil вместо Decorator (отключенный декоратор), не должен ломать маршрутизацию: приложение
// RU: либо не строится с ошибкой, называющей декоратор, либо nil-декоратор пропускается и запрос обслуживается.
func TestAsDecorator_NilDecoratorIsSkippedOrRejected(t *testing.T) {
	var r *router.Router
	app := fx.New(
		fx.NopLogger,
		provider.Module,
		router.Module,
		fx.Supply(testutil.Settings("a")),
		fx.Provide(func() provider.CredentialResolver { return &testutil.Resolver{} }),
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("a", provider.ClassWeb) }),
		router.AsDecorator(func() router.Decorator { return nil }),
		fx.Populate(&r),
	)
	if err := app.Err(); err != nil {
		assert.Contains(t, strings.ToLower(err.Error()), "decorator", "the error names the problem")
		return
	}
	require.NotNil(t, r)

	var res router.Result
	var routeErr error
	require.NotPanics(t, func() { res, routeErr = r.Route(context.Background(), webQuery) }, "a nil decorator does not panic")

	require.NoError(t, routeErr)
	assert.Equal(t, "a", res.ServedBy)
}
