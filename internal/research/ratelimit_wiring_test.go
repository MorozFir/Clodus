package research_test

import (
	"bytes"
	"context"
	"encoding/json"
	"testing"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/state"
)

const limitedConfig = `research:
  providers: [fake]
  limits:
    fake:
      rate: 2
      interval_seconds: 3600
      quota: 50
`

type limitDeps struct {
	fx.In

	Limiter  *ratelimit.Limiter
	Tracker  *ratelimit.Tracker
	Reporter *ratelimit.Reporter
	Router   *router.Router
	Store    *state.Store
	Root     *cobra.Command
}

func TestModule_ProvidesRateLimiterAndUsageCommand(t *testing.T) {
	inTempDir(t, limitedConfig)
	var in limitDeps

	start(t, fx.New(graph(
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("fake", provider.ClassWeb) }),
		fx.Populate(&in),
	)...))

	ctx := context.Background()
	for range 2 {
		res, err := in.Router.Route(ctx, provider.Query{Class: provider.ClassWeb, Text: "q"})
		require.NoError(t, err)
		assert.Equal(t, "fake", res.ServedBy)
	}
	_, err := in.Router.Route(ctx, provider.Query{Class: provider.ClassWeb, Text: "q"})
	require.ErrorIs(t, err, router.ErrAllFailed, "the limiter is registered as a router decorator: the third request is skipped")

	applied, err := in.Store.Applied(ctx, "research_ratelimit")
	require.NoError(t, err)
	assert.NotEmpty(t, applied, "the migration of the limiter is registered with the state store")

	usage, _, ferr := in.Root.Find([]string{"research", "usage"})
	require.NoError(t, ferr)
	assert.Equal(t, "usage", usage.Name())
	var out bytes.Buffer
	in.Root.SetOut(&out)
	in.Root.SetArgs([]string{"research", "usage", "--json"})
	require.NoError(t, in.Root.ExecuteContext(ctx))
	var report ratelimit.Report
	require.NoError(t, json.Unmarshal(out.Bytes(), &report))
	assert.Equal(t, in.Tracker.SessionID(), report.Session)
	var got ratelimit.ProviderUsage
	for _, p := range report.Providers {
		if p.Provider == "fake" {
			got = p
		}
	}
	require.Equal(t, "fake", got.Provider, "the registered provider is in the report: %v", report.Providers)
	assert.Equal(t, 2, got.RequestsToday)
	assert.Equal(t, 2, got.RequestsSession)
	assert.Equal(t, 50, got.Quota)
	require.NotNil(t, got.Rate)
	assert.Equal(t, ratelimit.RateInfo{Requests: 2, IntervalSeconds: 3600}, *got.Rate)
	require.NotNil(t, got.LastFailure, "the skipped request is recorded")
	assert.Equal(t, ratelimit.ReasonRateLimit, got.LastFailure.Reason)
	assert.NotNil(t, in.Limiter)
	assert.NotNil(t, in.Reporter)
}

func TestModule_InvalidLimitSettingsFailTheGraph(t *testing.T) {
	inTempDir(t, "research:\n  providers: [fake]\n  limits:\n    fake:\n      rate: 0\n      interval_seconds: 60\n")
	var limiter *ratelimit.Limiter

	app := fx.New(graph(
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("fake", provider.ClassWeb) }),
		fx.Populate(&limiter),
	)...)

	require.Error(t, app.Err(), "the application does not start with an invalid limit")
	assert.Contains(t, app.Err().Error(), "fake")
	assert.Contains(t, app.Err().Error(), "rate")
}

func TestModule_DefaultLimitsApplyWithoutConfiguration(t *testing.T) {
	inTempDir(t, "research:\n  providers: [arxiv]\n")
	var reporter *ratelimit.Reporter
	var root *cobra.Command

	start(t, fx.New(graph(
		fx.Populate(&reporter, &root),
	)...))

	report, err := reporter.Report(context.Background(), "any-session")
	require.NoError(t, err)
	ids := make([]string, 0, len(report.Providers))
	for _, p := range report.Providers {
		ids = append(ids, p.Provider)
	}
	assert.Equal(t, []string{"arxiv", "context7", "deepwiki", "github-search", "searxng"}, ids, "defaults of the free providers are listed with the registry entry; the self-hosted searxng entry has no published limit")
	for _, p := range report.Providers {
		if p.Provider == "searxng" {
			assert.Nil(t, p.Rate, "searxng has no published default rate")
			continue
		}
		require.NotNil(t, p.Rate, "default rate of %s", p.Provider)
	}
	assert.Equal(t, ratelimit.RateInfo{Requests: 1, IntervalSeconds: 3}, *report.Providers[0].Rate)
}
