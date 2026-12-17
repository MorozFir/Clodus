package ratelimit_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
)

func settingsWith(id string, ls rconfig.LimitSettings) rconfig.Settings {
	return rconfig.Settings{Limits: map[string]rconfig.LimitSettings{id: ls}}
}

func TestResolve_NoUserLimitsGivesDefaults(t *testing.T) {
	got, err := ratelimit.Resolve(rconfig.Settings{})

	require.NoError(t, err)
	assert.Equal(t, ratelimit.DefaultLimits(), got)
	assert.Len(t, got, 4)
}

func TestResolve_RejectsInvalidLimitSettings(t *testing.T) {
	valid := rconfig.LimitSettings{Rate: 5, IntervalSeconds: 60, MaxWaitSeconds: 3, Quota: 10}
	t.Run("zero rate", func(t *testing.T) {
		ls := valid
		ls.Rate = 0

		_, err := ratelimit.Resolve(settingsWith("custom", ls))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "custom")
		assert.Contains(t, err.Error(), "rate")
	})
	t.Run("negative rate", func(t *testing.T) {
		ls := valid
		ls.Rate = -1

		_, err := ratelimit.Resolve(settingsWith("custom", ls))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "custom")
		assert.Contains(t, err.Error(), "rate")
	})
	t.Run("zero interval", func(t *testing.T) {
		ls := valid
		ls.IntervalSeconds = 0

		_, err := ratelimit.Resolve(settingsWith("custom", ls))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "custom")
		assert.Contains(t, err.Error(), "interval_seconds")
	})
	t.Run("negative interval", func(t *testing.T) {
		ls := valid
		ls.IntervalSeconds = -5

		_, err := ratelimit.Resolve(settingsWith("custom", ls))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "interval_seconds")
	})
	t.Run("negative max wait", func(t *testing.T) {
		ls := valid
		ls.MaxWaitSeconds = -1

		_, err := ratelimit.Resolve(settingsWith("custom", ls))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "custom")
		assert.Contains(t, err.Error(), "max_wait_seconds")
	})
	t.Run("negative quota", func(t *testing.T) {
		ls := valid
		ls.Quota = -1

		_, err := ratelimit.Resolve(settingsWith("custom", ls))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "custom")
		assert.Contains(t, err.Error(), "quota")
	})
	t.Run("rate above the upper bound", func(t *testing.T) {
		ls := valid
		ls.Rate = 1_000_001

		_, err := ratelimit.Resolve(settingsWith("custom", ls))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "rate")
	})
	t.Run("interval above the upper bound", func(t *testing.T) {
		ls := valid
		ls.IntervalSeconds = 86401

		_, err := ratelimit.Resolve(settingsWith("custom", ls))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "interval_seconds")
	})
	t.Run("max wait above the upper bound", func(t *testing.T) {
		ls := valid
		ls.MaxWaitSeconds = 86401

		_, err := ratelimit.Resolve(settingsWith("custom", ls))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "max_wait_seconds")
	})
	t.Run("invalid entry of a default provider", func(t *testing.T) {
		ls := valid
		ls.Rate = 0

		_, err := ratelimit.Resolve(settingsWith("arxiv", ls))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "arxiv")
	})
	t.Run("the bounds themselves are valid", func(t *testing.T) {
		ls := rconfig.LimitSettings{Rate: 1_000_000, IntervalSeconds: 86400, MaxWaitSeconds: 86400}

		got, err := ratelimit.Resolve(settingsWith("custom", ls))

		require.NoError(t, err)
		assert.Equal(t, ratelimit.Limit{Rate: 1_000_000, Interval: 86400 * time.Second, MaxWait: 86400 * time.Second}, got["custom"])
	})
}

func TestResolve_UserEntryReplacesDefaultOfSameID(t *testing.T) {
	got, err := ratelimit.Resolve(settingsWith("context7", rconfig.LimitSettings{Rate: 5, IntervalSeconds: 30, MaxWaitSeconds: 2}))

	require.NoError(t, err)
	assert.Equal(t, ratelimit.Limit{Rate: 5, Interval: 30 * time.Second, MaxWait: 2 * time.Second, Quota: 0}, got["context7"],
		"the entry replaces the default as a whole, the default quota of 32 does not leak in")
}

func TestResolve_UnsetMaxWaitUsesDefaultMaxWait(t *testing.T) {
	got, err := ratelimit.Resolve(settingsWith("custom", rconfig.LimitSettings{Rate: 5, IntervalSeconds: 30}))

	require.NoError(t, err)
	assert.Equal(t, ratelimit.Limit{Rate: 5, Interval: 30 * time.Second, MaxWait: ratelimit.DefaultMaxWait}, got["custom"])
}

func TestResolve_OtherDefaultsKept(t *testing.T) {
	got, err := ratelimit.Resolve(settingsWith("github-search", rconfig.LimitSettings{Rate: 3, IntervalSeconds: 10}))

	require.NoError(t, err)
	defaults := ratelimit.DefaultLimits()
	require.Len(t, defaults, 4)
	for _, id := range []string{"arxiv", "context7", "deepwiki"} {
		assert.Equal(t, defaults[id], got[id], "default of %s stays", id)
	}
	assert.Equal(t, 3, got["github-search"].Rate)
	assert.Len(t, got, 4)
}

func TestResolve_UserCanAddProviderWithoutDefault(t *testing.T) {
	got, err := ratelimit.Resolve(settingsWith("openalex", rconfig.LimitSettings{Rate: 10, IntervalSeconds: 1, Quota: 100000}))

	require.NoError(t, err)
	assert.Equal(t, ratelimit.Limit{Rate: 10, Interval: time.Second, MaxWait: ratelimit.DefaultMaxWait, Quota: 100000}, got["openalex"])
	assert.Len(t, got, 5)
}
