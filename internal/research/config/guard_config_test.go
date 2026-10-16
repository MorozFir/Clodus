package config_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

func TestLoad_GuardDefaults(t *testing.T) {
	got, err := rconfig.Load(load(t, "research:\n  providers: [alpha]\n"))

	require.NoError(t, err)
	assert.Equal(t, 80, got.Guard.MaxCodeFragment, "the default fragment length is 80 characters")
	assert.Empty(t, got.Guard.SecretAllowlist)
}

func TestLoad_GuardOverrides(t *testing.T) {
	t.Run("both keys", func(t *testing.T) {
		got, err := rconfig.Load(load(t, "research:\n  guard:\n    max_code_fragment: 120\n    secret_allowlist: ['^[0-9a-f]{40}$', 'EXAMPLE']\n"))

		require.NoError(t, err)
		assert.Equal(t, 120, got.Guard.MaxCodeFragment)
		assert.Equal(t, []string{"^[0-9a-f]{40}$", "EXAMPLE"}, got.Guard.SecretAllowlist)
	})
	t.Run("allow-list only keeps the default length", func(t *testing.T) {
		got, err := rconfig.Load(load(t, "research:\n  guard:\n    secret_allowlist: ['EXAMPLE']\n"))

		require.NoError(t, err)
		assert.Equal(t, []string{"EXAMPLE"}, got.Guard.SecretAllowlist)
		assert.Equal(t, 80, got.Guard.MaxCodeFragment)
	})
	t.Run("length only keeps the empty allow-list", func(t *testing.T) {
		got, err := rconfig.Load(load(t, "research:\n  guard:\n    max_code_fragment: 20\n"))

		require.NoError(t, err)
		assert.Equal(t, 20, got.Guard.MaxCodeFragment, "20 is the smallest accepted length")
		assert.Empty(t, got.Guard.SecretAllowlist)
	})
}

func TestLoad_MaxCodeFragmentTooSmallFails(t *testing.T) {
	t.Run("19 is rejected", func(t *testing.T) {
		_, err := rconfig.Load(load(t, "research:\n  guard:\n    max_code_fragment: 19\n"))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "research.guard.max_code_fragment")
	})
	t.Run("zero is rejected", func(t *testing.T) {
		_, err := rconfig.Load(load(t, "research:\n  guard:\n    max_code_fragment: 0\n"))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "research.guard.max_code_fragment")
	})
	t.Run("negative is rejected", func(t *testing.T) {
		_, err := rconfig.Load(load(t, "research:\n  guard:\n    max_code_fragment: -5\n"))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "research.guard.max_code_fragment")
	})
}

func TestLoad_InvalidAllowlistPatternNamesKey(t *testing.T) {
	const literal = "zq9-marker-pattern(["
	_, err := rconfig.Load(load(t, "research:\n  guard:\n    secret_allowlist: ['ok-pattern', '"+literal+"']\n"))

	require.Error(t, err)
	assert.Contains(t, err.Error(), "research.guard.secret_allowlist", "the error names the key")
	assert.NotContains(t, err.Error(), "zq9-marker", "the literal value of the allow-list is not echoed")
}
