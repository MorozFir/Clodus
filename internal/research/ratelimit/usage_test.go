package ratelimit_test

import (
	"context"
	"encoding/json"
	"math/rand"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: registryOf builds a registry that lists the given provider ids.
// RU: registryOf строит реестр, содержащий заданные id провайдеров.
func registryOf(t testing.TB, ids ...string) *provider.Registry {
	t.Helper()
	fakes := make([]provider.Provider, 0, len(ids))
	for _, id := range ids {
		fakes = append(fakes, testutil.NewFake(id, provider.ClassWeb))
	}
	reg, _ := testutil.NewRegistry(t, fakes...)
	return reg
}

func providerIDs(report ratelimit.Report) []string {
	ids := make([]string, 0, len(report.Providers))
	for _, p := range report.Providers {
		ids = append(ids, p.Provider)
	}
	return ids
}

func usageOf(t testing.TB, report ratelimit.Report, id string) ratelimit.ProviderUsage {
	t.Helper()
	for _, p := range report.Providers {
		if p.Provider == id {
			return p
		}
	}
	require.Failf(t, "provider is not in the report", "provider %q in %v", id, providerIDs(report))
	return ratelimit.ProviderUsage{}
}

func TestReport_ListsRequestsTodayAndSessionRateQuotaAndLastFailure(t *testing.T) {
	limits := map[string]ratelimit.Limit{"a": {Rate: 5, Interval: time.Minute, MaxWait: 10 * time.Second, Quota: 100}}
	e := newEnv(t, limits)
	ctx := context.Background()
	other := ratelimit.NewTracker(e.store.DB(), ratelimit.WithTrackerClock(e.clock.Now), ratelimit.WithSessionID("s-other"))
	old := ratelimit.NewTracker(e.store.DB(), ratelimit.WithTrackerClock(e.clock.Now), ratelimit.WithSessionID("s-old"))
	e.clock.Set(epoch.Add(-24 * time.Hour))
	// EN: yesterday: not counted today
	// RU: вчера: сегодня не учитывается
	admitAll(t, old, "a", 0, 4)
	e.clock.Set(epoch)
	admitAll(t, e.tracker, "a", 0, 3)
	admitAll(t, other, "a", 0, 2)
	require.NoError(t, e.tracker.RecordFailure(ctx, "a", "timeout"))
	reporter := ratelimit.NewReporter(e.tracker, limits, registryOf(t, "a"))

	report, err := reporter.Report(ctx, "s-main")

	require.NoError(t, err)
	assert.Equal(t, "2026-10-16", report.Day)
	assert.Equal(t, "s-main", report.Session)
	a := usageOf(t, report, "a")
	assert.Equal(t, 5, a.RequestsToday, "both sessions today, yesterday excluded")
	assert.Equal(t, 3, a.RequestsSession, "the session counts its own requests only")
	require.NotNil(t, a.Rate)
	assert.Equal(t, ratelimit.RateInfo{Requests: 5, IntervalSeconds: 60}, *a.Rate)
	assert.Equal(t, 100, a.Quota)
	require.NotNil(t, a.LastFailure)
	assert.Equal(t, "timeout", a.LastFailure.Reason)
	assert.True(t, a.LastFailure.At.Equal(epoch))
	again, err := reporter.Report(ctx, "s-other")
	require.NoError(t, err)
	assert.Equal(t, "s-other", again.Session)
	assert.Equal(t, 2, usageOf(t, again, "a").RequestsSession)
}

func TestReport_SortedByProviderIDAndIncludesRegistryEntries(t *testing.T) {
	limits := map[string]ratelimit.Limit{"limited-only": {Rate: 1, Interval: time.Second}}
	e := newEnv(t, limits)
	admitAll(t, e.tracker, "ghost", 0, 2)
	reporter := ratelimit.NewReporter(e.tracker, limits, registryOf(t, "zeta", "alpha", "mid"))

	report, err := reporter.Report(context.Background(), "s-main")

	require.NoError(t, err)
	assert.Equal(t, []string{"alpha", "ghost", "limited-only", "mid", "zeta"}, providerIDs(report),
		"union of registry entries, configured limits and recorded activity, sorted by id")
	idle := usageOf(t, report, "alpha")
	assert.Zero(t, idle.RequestsToday)
	assert.Zero(t, idle.RequestsSession)
	assert.Nil(t, idle.LastFailure)
	assert.Nil(t, idle.Rate)
	assert.Equal(t, 2, usageOf(t, report, "ghost").RequestsToday)
	assert.NotNil(t, usageOf(t, report, "limited-only").Rate)
}

func TestReport_ProviderWithoutLimitHasNullRate(t *testing.T) {
	e := newEnv(t, nil)
	admitAll(t, e.tracker, "free", 0, 3)
	reporter := ratelimit.NewReporter(e.tracker, nil, registryOf(t, "free"))

	report, err := reporter.Report(context.Background(), "s-main")

	require.NoError(t, err)
	free := usageOf(t, report, "free")
	assert.Nil(t, free.Rate)
	assert.Zero(t, free.Quota)
	assert.Equal(t, 3, free.RequestsToday)
	assert.Equal(t, 3, free.RequestsSession)
	encoded, err := json.Marshal(free)
	require.NoError(t, err)
	assert.JSONEq(t, `{"provider":"free","requests_today":3,"requests_session":3,"rate":null,"quota":0,"last_failure":null}`, string(encoded))
}

func TestReport_DatabaseErrorIsReturned(t *testing.T) {
	e := newEnv(t, nil)
	reporter := ratelimit.NewReporter(e.tracker, nil, registryOf(t, "a"))
	_, err := reporter.Report(context.Background(), "s-main")
	require.NoError(t, err, "the report works before the failure")
	require.NoError(t, e.store.Close())

	_, err = reporter.Report(context.Background(), "s-main")

	require.Error(t, err)
	assert.NotContains(t, err.Error(), "SELECT")
}

func TestObserver_RecordsLastFailureReasonAndTime(t *testing.T) {
	e := newEnv(t, nil)
	ctx := context.Background()
	admitAll(t, e.tracker, "p", 0, 1)

	require.NoError(t, e.limiter.Observe(ctx, "p", "timeout"))
	first := countsOf(t, e.tracker, "s-main", "p").LastFailure
	e.clock.Advance(time.Minute)
	require.NoError(t, e.limiter.Observe(ctx, "p", "error"))
	second := countsOf(t, e.tracker, "s-main", "p").LastFailure

	require.NotNil(t, first)
	assert.Equal(t, "timeout", first.Reason)
	assert.True(t, first.At.Equal(epoch))
	require.NotNil(t, second)
	assert.Equal(t, "error", second.Reason, "the latest failure replaces the previous one")
	assert.True(t, second.At.Equal(epoch.Add(time.Minute)))
	assert.Equal(t, time.UTC, second.At.Location())
}

func TestObserver_EmptyReasonIsIgnored(t *testing.T) {
	e := newEnv(t, nil)
	ctx := context.Background()
	require.NoError(t, e.limiter.Observe(ctx, "p", "timeout"), "a failure is recorded")

	require.NoError(t, e.limiter.Observe(ctx, "p", ""))
	require.NoError(t, e.limiter.Observe(ctx, "q", ""))

	assert.Equal(t, "timeout", countsOf(t, e.tracker, "s-main", "p").LastFailure.Reason)
	assert.False(t, hasRow(t, e.tracker, "s-main", "q"), "a success creates no failure row")
}

func TestObserver_SuccessDoesNotClearLastFailure(t *testing.T) {
	e := newEnv(t, nil)
	ctx := context.Background()
	require.NoError(t, e.limiter.Observe(ctx, "p", "empty"))

	require.NoError(t, e.limiter.Decorator()(ctx, attemptOf("p")))
	require.NoError(t, e.limiter.Observe(ctx, "p", ""))

	failure := countsOf(t, e.tracker, "s-main", "p").LastFailure
	require.NotNil(t, failure, "a later success does not clear the failure")
	assert.Equal(t, "empty", failure.Reason)
}

func TestObserver_DatabaseErrorIsReturned(t *testing.T) {
	e := newEnv(t, nil)
	require.NoError(t, e.limiter.Observe(context.Background(), "p", "error"))
	require.NoError(t, e.store.Close())

	err := e.limiter.Observe(context.Background(), "p", "error")

	require.Error(t, err)
	assert.NotContains(t, err.Error(), "INSERT")
}

func TestReport_SumOfRequestsTodayEqualsAdmittedProperty(t *testing.T) {
	rng := rand.New(rand.NewSource(424242))
	ids := []string{"a", "b", "c", "d", "e"}
	for round := range 5 {
		limits := map[string]ratelimit.Limit{
			"a": {Rate: 1000, Interval: time.Second, Quota: 1 + rng.Intn(6)},
			"b": {Rate: 1000, Interval: time.Second, Quota: 1 + rng.Intn(6)},
		}
		e := newEnv(t, limits)
		dec := e.limiter.Decorator()
		admitted := 0
		for range 40 {
			id := ids[rng.Intn(len(ids))]
			if rng.Intn(5) == 0 {
				// EN: an attempt of the previous day
				// RU: попытка предыдущего дня
				e.clock.Set(epoch.Add(-24 * time.Hour))
				_ = e.tracker.Admit(context.Background(), id, limits[id].Quota)
				continue
			}
			e.clock.Set(epoch)
			if dec(context.Background(), attemptOf(id)) == nil {
				admitted++
			}
		}
		e.clock.Set(epoch)
		reporter := ratelimit.NewReporter(e.tracker, limits, registryOf(t, ids...))

		report, err := reporter.Report(context.Background(), "s-main")

		require.NoError(t, err)
		sum := 0
		for _, p := range report.Providers {
			sum += p.RequestsToday
		}
		assert.Equal(t, admitted, sum, "round %d", round)
	}
}
