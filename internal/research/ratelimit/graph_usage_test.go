package ratelimit_test

import (
	"bytes"
	"context"
	"io"
	"log/slog"
	"path/filepath"
	"testing"
	"time"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/config"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
	"github.com/MorozFir/clodus/internal/state"
)

// EN: usageGraph is the graph that the usage command needs: the state module, the research tools command with its
// EN: subcommand group, the router and ratelimit.Module.
// RU: usageGraph - граф, нужный команде usage: модуль состояния, команда инструментов исследований с группой подкоманд,
// RU: маршрутизатор и ratelimit.Module.
func usageGraph(t *testing.T, extra ...fx.Option) []fx.Option {
	t.Helper()
	return append([]fx.Option{
		fx.NopLogger,
		fx.Provide(func() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }),
		fx.Supply(config.Dir(filepath.Join(t.TempDir(), ".clodus"))),
		fx.Provide(func() provider.CredentialResolver { return &testutil.Resolver{} }),
		state.Module, audit.Module, provider.Module, router.Module, fetch.Module, tools.Module,
		fx.Provide(cli.NewRoot),
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("a", provider.ClassWeb) }),
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("b", provider.ClassWeb) }),
		ratelimit.Module,
	}, extra...)
}

func TestResearchUsage_ThroughFxGraphReportsStoredCounts(t *testing.T) {
	settings := testutil.Settings("a", "b")
	var (
		root     *cobra.Command
		tracker  *ratelimit.Tracker
		reporter *ratelimit.Reporter
	)
	before := time.Now().UTC().Format("2006-01-02")
	app := fx.New(usageGraph(t,
		fx.Supply(settingsWithLimits(settings)),
		fx.Populate(&root, &tracker, &reporter),
	)...)
	require.NoError(t, app.Err())
	require.NoError(t, app.Start(context.Background()))
	t.Cleanup(func() { _ = app.Stop(context.Background()) })
	ctx := context.Background()
	admitAll(t, tracker, "a", 0, 3)
	require.NoError(t, tracker.RecordFailure(ctx, "a", "timeout"))

	var out, errOut bytes.Buffer
	root.SetOut(&out)
	root.SetErr(&errOut)
	root.SetArgs([]string{"research", "usage", "--json"})
	err := root.ExecuteContext(ctx)

	require.NoError(t, err)
	assert.Empty(t, errOut.String())
	report := decodeObject(t, out.Bytes())
	assert.Contains(t, []string{before, time.Now().UTC().Format("2006-01-02")}, report["day"])
	assert.Equal(t, tracker.SessionID(), report["session"], "this session is the session of the running process")
	a := providerNamed(t, report, "a")
	assert.EqualValues(t, 3, a["requests_today"])
	assert.EqualValues(t, 3, a["requests_session"])
	assert.EqualValues(t, 100, a["quota"])
	assert.Equal(t, map[string]any{"requests": float64(5), "interval_seconds": float64(60)}, a["rate"])
	failure, ok := a["last_failure"].(map[string]any)
	require.True(t, ok)
	assert.Equal(t, "timeout", failure["reason"])
	b := providerNamed(t, report, "b")
	assert.Nil(t, b["rate"], "a registry entry without a configured limit has no rate")
	assert.EqualValues(t, 0, b["requests_today"])
	assert.NotNil(t, providerNamed(t, report, "arxiv")["rate"], "the default limits are listed as well")
}

// EN: settingsWithLimits adds the limit of provider a to the settings.
// RU: settingsWithLimits добавляет к настройкам ограничение провайдера a.
func settingsWithLimits(s rconfig.Settings) rconfig.Settings {
	s.Limits = map[string]rconfig.LimitSettings{"a": {Rate: 5, IntervalSeconds: 60, MaxWaitSeconds: 3, Quota: 100}}
	return s
}

// EN: providerNamed returns the report row of the provider.
// RU: providerNamed возвращает строку отчета для провайдера.
func providerNamed(t *testing.T, report map[string]any, id string) map[string]any {
	t.Helper()
	providers, ok := report["providers"].([]any)
	require.True(t, ok)
	for _, raw := range providers {
		row, isRow := raw.(map[string]any)
		require.True(t, isRow)
		if row["provider"] == id {
			return row
		}
	}
	require.Failf(t, "provider is not in the report", "provider %q", id)
	return nil
}
