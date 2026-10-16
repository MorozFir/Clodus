package tools_test

import (
	"context"
	"io"
	"log/slog"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/config"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
	"github.com/MorozFir/clodus/internal/state"
)

// EN: sessionBase is the graph of the tools service without the tools module, so that a test chooses how the session id is
// EN: provided.
// RU: sessionBase - граф сервиса инструментов без модуля инструментов, чтобы тест сам выбирал, как передается
// RU: идентификатор сессии.
func sessionBase(t *testing.T, extra ...fx.Option) []fx.Option {
	t.Helper()
	return append([]fx.Option{
		fx.NopLogger,
		fx.Provide(func() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }),
		fx.Supply(config.Dir(filepath.Join(t.TempDir(), ".clodus"))),
		fx.Supply(testutil.Settings("a")),
		fx.Provide(func() provider.CredentialResolver { return &testutil.Resolver{} }),
		state.Module, audit.Module, provider.Module, router.Module, fetch.Module,
		fx.Provide(cli.NewRoot),
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("a", provider.ClassWeb) }),
	}, extra...)
}

// EN: startApp builds and starts the application and stops it when the test ends.
// RU: startApp строит и запускает приложение и останавливает его по завершении теста.
func startApp(t *testing.T, options []fx.Option) {
	t.Helper()
	app := fx.New(options...)
	require.NoError(t, app.Err())
	require.NoError(t, app.Start(context.Background()))
	t.Cleanup(func() { _ = app.Stop(context.Background()) })
}

// EN: tools.Module provides one session id per graph: every consumer inside a graph sees the same value, it is not empty,
// EN: and a second graph gets another one.
// RU: tools.Module поставляет один идентификатор сессии на граф: все потребители внутри графа видят одно значение, оно
// RU: не пусто, а второй граф получает другое.
func TestSessionID_IsGeneratedOncePerGraph(t *testing.T) {
	// EN: The values are optional so that a graph without the provider fails the assertions, not the build.
	// RU: Значения необязательны, чтобы граф без поставщика проваливал проверки, а не построение.
	type inputs struct {
		fx.In

		First  tools.SessionID `optional:"true"`
		Second tools.SessionID `optional:"true"`
		Svc    *tools.Service
	}
	type ids struct {
		first, second tools.SessionID
		svc           *tools.Service
	}
	build := func() ids {
		var got ids
		startApp(t, sessionBase(t, tools.Module, fx.Invoke(func(in inputs) {
			got = ids{first: in.First, second: in.Second, svc: in.Svc}
		})))
		return got
	}

	one, two := build(), build()

	assert.NotEmpty(t, string(one.first))
	assert.Equal(t, one.first, one.second, "the value is created once inside a graph")
	assert.Equal(t, string(one.first), one.svc.SessionID(), "the service takes the value of the graph")
	assert.NotEqual(t, one.first, two.first, "another graph is another session")
	assert.Equal(t, string(two.first), two.svc.SessionID())
}

// EN: A session id given to the service constructor through the fx inputs is the default session of the service, and the
// EN: option WithSessionID keeps working.
// RU: Идентификатор сессии, переданный конструктору сервиса через входы fx, - сессия сервиса по умолчанию, а опция
// RU: WithSessionID продолжает работать.
func TestService_SessionIDComesFromTheProvidedValue(t *testing.T) {
	var svc *tools.Service
	startApp(t, sessionBase(t,
		fx.Supply(tools.SessionID("provided-session")),
		fx.Provide(tools.NewSource, tools.NewServiceFromParams),
		fx.Populate(&svc),
	))

	assert.Equal(t, "provided-session", svc.SessionID())

	h := newHarness(t, harnessOptions{providers: asProviders(fakeFor("a")), serviceOpts: []tools.Option{tools.WithSessionID("explicit")}})
	assert.Equal(t, "explicit", h.svc.SessionID())
}
