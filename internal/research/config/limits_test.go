package config_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	appconfig "github.com/MorozFir/clodus/internal/config"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

func TestLoad_LimitsKeyIsDecoded(t *testing.T) {
	absent, absentErr := rconfig.Load(load(t, "research:\n  providers: [a]\n"))
	require.NoError(t, absentErr)
	assert.Empty(t, absent.Limits, "without the key there are no entries")

	got, err := rconfig.Load(load(t, `research:
  providers: [arxiv, custom]
  limits:
    arxiv:
      rate: 1
      interval_seconds: 3
      max_wait_seconds: 10
    custom:
      rate: 5
      interval_seconds: 60
      quota: 100
`))

	require.NoError(t, err)
	assert.Equal(t, map[string]rconfig.LimitSettings{
		"arxiv":  {Rate: 1, IntervalSeconds: 3, MaxWaitSeconds: 10},
		"custom": {Rate: 5, IntervalSeconds: 60, Quota: 100},
	}, got.Limits)
	assert.Equal(t, []string{"arxiv", "custom"}, got.Providers, "other keys of the section are unaffected")
	assert.Equal(t, 20, got.TimeoutSeconds)
}

func TestLoad_UnknownKeyInLimitEntryIsRejected(t *testing.T) {
	t.Run("unknown key", func(t *testing.T) {
		_, err := rconfig.Load(load(t, "research:\n  limits:\n    arxiv:\n      rate: 1\n      bogus: 1\n"))

		require.ErrorIs(t, err, appconfig.ErrUnknownKey)
		assert.Contains(t, err.Error(), "research.limits.arxiv.bogus")
	})
	t.Run("misspelled quota", func(t *testing.T) {
		_, err := rconfig.Load(load(t, "research:\n  limits:\n    github:\n      rate: 10\n      interval_seconds: 60\n      quotas: 5\n"))

		require.ErrorIs(t, err, appconfig.ErrUnknownKey)
		assert.Contains(t, err.Error(), "research.limits.github.quotas")
	})
}

func TestLoad_LimitsEntryWithWrongTypeIsRejected(t *testing.T) {
	_, err := rconfig.Load(load(t, "research:\n  limits:\n    arxiv:\n      rate: fast\n"))

	require.ErrorIs(t, err, appconfig.ErrInvalidSection)
}
