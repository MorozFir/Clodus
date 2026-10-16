package ratelimit_test

import (
	"bytes"
	"context"
	"io"
	"log/slog"
	"math/rand"
	"path/filepath"
	"testing"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/config"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
	"github.com/MorozFir/clodus/internal/state"
)

// EN: sessionGraphIn is the graph of the usage command and the tools service over the local directory dir; two graphs over
// EN: one directory share state.db as two CLI processes do.
// RU: sessionGraphIn - граф команды usage и сервиса инструментов над локальным каталогом dir; два графа над одним каталогом
// RU: делят state.db так же, как два процесса CLI.
func sessionGraphIn(dir string, extra ...fx.Option) []fx.Option {
	return append([]fx.Option{
		fx.NopLogger,
		fx.Provide(func() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }),
		fx.Supply(config.Dir(dir)),
		fx.Supply(settingsWithLimits(testutil.Settings("a"))),
		fx.Provide(func() provider.CredentialResolver { return &testutil.Resolver{} }),
		state.Module, audit.Module, provider.Module, router.Module, fetch.Module, tools.Module,
		fx.Provide(cli.NewRoot),
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("a", provider.ClassWeb) }),
		ratelimit.Module,
	}, extra...)
}

// EN: startGraph builds and starts the graph and stops it when the test ends.
// RU: startGraph строит и запускает граф и останавливает его по завершении теста.
func startGraph(t *testing.T, options []fx.Option) {
	t.Helper()
	app := fx.New(options...)
	require.NoError(t, app.Err())
	require.NoError(t, app.Start(context.Background()))
	t.Cleanup(func() { _ = app.Stop(context.Background()) })
}

// EN: runUsageJSON runs `research usage --json <args>` on the root command and decodes the report.
// RU: runUsageJSON выполняет `research usage --json <args>` на корневой команде и декодирует отчет.
func runUsageJSON(t *testing.T, root *cobra.Command, args ...string) map[string]any {
	t.Helper()
	var out, errOut bytes.Buffer
	root.SetOut(&out)
	root.SetErr(&errOut)
	root.SetArgs(append([]string{"research", "usage", "--json"}, args...))
	require.NoError(t, root.ExecuteContext(context.Background()), errOut.String())
	return decodeObject(t, out.Bytes())
}

// EN: routeN routes n web queries through the router.
// RU: routeN маршрутизирует n веб-запросов через маршрутизатор.
func routeN(t *testing.T, r *router.Router, n int) {
	t.Helper()
	for range n {
		_, err := r.Route(context.Background(), provider.Query{Class: provider.ClassWeb, Text: "query"})
		require.NoError(t, err)
	}
}

// EN: In one graph the tracker of the usage report and the tools service share the session id, and it is not empty.
// RU: В одном графе трекер отчета об использовании и сервис инструментов делят идентификатор сессии, и он не пуст.
func TestTracker_SessionIDEqualsServiceSessionID(t *testing.T) {
	var (
		tracker *ratelimit.Tracker
		svc     *tools.Service
	)
	startGraph(t, sessionGraphIn(filepath.Join(t.TempDir(), ".clodus"), fx.Populate(&tracker, &svc)))

	assert.NotEmpty(t, svc.SessionID())
	assert.NotEmpty(t, tracker.SessionID())
	assert.Equal(t, svc.SessionID(), tracker.SessionID())
}

// EN: Without tools.Module the tracker still gets a generated id (different per graph), and a tools.SessionID supplied to
// EN: the graph is the id of the tracker.
// RU: Без tools.Module трекер по-прежнему получает сгенерированный идентификатор (разный для каждого графа), а
// RU: tools.SessionID, переданный в граф, становится идентификатором трекера.
func TestTracker_WithoutToolsModuleGetsGeneratedSessionID(t *testing.T) {
	withoutTools := func(extra ...fx.Option) []fx.Option {
		return append([]fx.Option{
			fx.NopLogger,
			fx.Provide(func() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }),
			fx.Supply(config.Dir(filepath.Join(t.TempDir(), ".clodus"))),
			fx.Supply(settingsWithLimits(testutil.Settings("a"))),
			fx.Provide(func() provider.CredentialResolver { return &testutil.Resolver{} }),
			state.Module, provider.Module,
			fx.Provide(ratelimit.NewTrackerFromStore),
		}, extra...)
	}
	var first, second, supplied *ratelimit.Tracker
	startGraph(t, withoutTools(fx.Populate(&first)))
	startGraph(t, withoutTools(fx.Populate(&second)))
	assert.NotEmpty(t, first.SessionID())
	assert.NotEmpty(t, second.SessionID())
	assert.NotEqual(t, first.SessionID(), second.SessionID(), "a generated id differs between graphs")

	startGraph(t, sessionGraphIn(filepath.Join(t.TempDir(), ".clodus"),
		fx.Decorate(func(tools.SessionID) tools.SessionID { return "supplied-session" }),
		fx.Populate(&supplied)))

	assert.Equal(t, "supplied-session", supplied.SessionID(), "the tracker takes the id that the graph provides")
}

// EN: `research usage --session <id>` with the id of the service of another graph over the same state.db reports the number
// EN: of admitted attempts of that session and names the session.
// RU: `research usage --session <id>` с идентификатором сервиса другого графа над той же state.db сообщает число допущенных
// RU: попыток этой сессии и называет сессию.
func TestUsageCommand_SessionOfAnotherGraphIsReported(t *testing.T) {
	dir := filepath.Join(t.TempDir(), ".clodus")
	var (
		firstRouter *router.Router
		firstSvc    *tools.Service
		root        *cobra.Command
		secondSvc   *tools.Service
	)
	startGraph(t, sessionGraphIn(dir, fx.Populate(&firstRouter, &firstSvc)))
	routeN(t, firstRouter, 3)
	session := firstSvc.SessionID()
	require.NotEmpty(t, session)
	startGraph(t, sessionGraphIn(dir, fx.Populate(&root, &secondSvc)))

	report := runUsageJSON(t, root, "--session", session)

	assert.Equal(t, session, report["session"])
	row := providerNamed(t, report, "a")
	assert.EqualValues(t, 3, row["requests_session"])
	assert.EqualValues(t, 3, row["requests_today"])
	assert.NotEqual(t, session, secondSvc.SessionID(), "the second graph is another session")
}

// EN: Without --session the report is about the session of the running process, which is the session of its service.
// RU: Без --session отчет относится к сессии работающего процесса, то есть к сессии его сервиса.
func TestUsageCommand_DefaultSessionStaysTheProcessSession(t *testing.T) {
	dir := filepath.Join(t.TempDir(), ".clodus")
	var (
		r       *router.Router
		svc     *tools.Service
		tracker *ratelimit.Tracker
		root    *cobra.Command
	)
	startGraph(t, sessionGraphIn(dir, fx.Populate(&r, &svc, &tracker, &root)))
	routeN(t, r, 2)

	report := runUsageJSON(t, root)

	assert.Equal(t, tracker.SessionID(), report["session"])
	assert.Equal(t, svc.SessionID(), report["session"], "the session of the process is the one of the service")
	assert.EqualValues(t, 2, providerNamed(t, report, "a")["requests_session"])
}

// EN: For any two application graphs, the session ids of their tracker and service are equal inside one graph and different
// EN: between graphs.
// RU: Для любых двух графов приложения идентификаторы сессии их трекера и сервиса равны внутри графа и различны между
// RU: графами.
func TestTracker_PropertySessionIDsAreSharedInsideGraphAndDistinctBetweenGraphs(t *testing.T) {
	rng := rand.New(rand.NewSource(20261016))
	graphs := 2 + rng.Intn(4)
	seen := map[string]int{}
	for i := range graphs {
		var (
			tracker *ratelimit.Tracker
			svc     *tools.Service
		)
		startGraph(t, sessionGraphIn(filepath.Join(t.TempDir(), ".clodus"), fx.Populate(&tracker, &svc)))

		assert.NotEmpty(t, svc.SessionID(), "graph %d", i)
		assert.Equal(t, svc.SessionID(), tracker.SessionID(), "graph %d", i)
		if previous, dup := seen[tracker.SessionID()]; dup {
			assert.Failf(t, "session id repeats between graphs", "graph %d repeats graph %d", i, previous)
		}
		seen[tracker.SessionID()] = i
	}
}
