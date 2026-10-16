package guard_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	appconfig "github.com/MorozFir/clodus/internal/config"
	"github.com/MorozFir/clodus/internal/research/guard"
)

// EN: loadConfig writes the YAML text to a temporary file and loads it as the clodus configuration.
// RU: loadConfig записывает YAML-текст во временный файл и загружает его как конфигурацию clodus.
func loadConfig(t *testing.T, body string) *appconfig.Config {
	t.Helper()
	path := filepath.Join(t.TempDir(), ".clodus", "config.yaml")
	require.NoError(t, os.MkdirAll(filepath.Dir(path), 0o700))
	require.NoError(t, os.WriteFile(path, []byte(body), 0o600))
	cfg, err := appconfig.Load(path)
	require.NoError(t, err)
	return cfg
}

func TestLoadSettings_Defaults(t *testing.T) {
	t.Run("absent section", func(t *testing.T) {
		got, err := guard.LoadSettings(loadConfig(t, "research:\n  providers: [a]\n"))

		require.NoError(t, err)
		assert.False(t, got.LocalOnly)
		assert.Empty(t, got.ProviderAllowlist)
		assert.Nil(t, got.LocalProviders, "an absent local_providers key is nil")
	})
	t.Run("nil configuration", func(t *testing.T) {
		got, err := guard.LoadSettings(nil)

		require.NoError(t, err)
		assert.False(t, got.LocalOnly)
		assert.Nil(t, got.LocalProviders)
	})
	t.Run("section without local_providers", func(t *testing.T) {
		got, err := guard.LoadSettings(loadConfig(t, "security:\n  local_only: true\n"))

		require.NoError(t, err)
		assert.True(t, got.LocalOnly)
		assert.Nil(t, got.LocalProviders)
		assert.Empty(t, got.ProviderAllowlist)
	})
}

func TestLoadSettings_Values(t *testing.T) {
	t.Run("all keys", func(t *testing.T) {
		got, err := guard.LoadSettings(loadConfig(t,
			"security:\n  local_only: true\n  provider_allowlist: [a, b]\n  local_providers: [searx, crawl]\n"))

		require.NoError(t, err)
		assert.Equal(t, guard.Settings{
			LocalOnly: true, ProviderAllowlist: []string{"a", "b"}, LocalProviders: []string{"searx", "crawl"},
		}, got)
	})
	t.Run("empty local_providers differs from an absent key", func(t *testing.T) {
		got, err := guard.LoadSettings(loadConfig(t, "security:\n  local_only: true\n  local_providers: []\n"))

		require.NoError(t, err)
		require.NotNil(t, got.LocalProviders, "an explicit empty list is not nil")
		assert.Empty(t, got.LocalProviders)
	})
}

func TestLoadSettings_UnknownKeyNamesPath(t *testing.T) {
	_, err := guard.LoadSettings(loadConfig(t, "security:\n  local_onl: true\n"))

	require.ErrorIs(t, err, appconfig.ErrUnknownKey)
	assert.Contains(t, err.Error(), "security.local_onl")
}

func TestLoadSettings_SectionNameIsSecurity(t *testing.T) {
	assert.Equal(t, "security", guard.SectionName)

	other, err := guard.LoadSettings(loadConfig(t, "research:\n  providers: [a]\n"))
	require.NoError(t, err)
	assert.False(t, other.LocalOnly, "a key in another section does not count")

	_, err = guard.LoadSettings(loadConfig(t, "security:\n  provider_allowlist: not-a-list\n"))
	assert.ErrorIs(t, err, appconfig.ErrInvalidSection, "a value of the wrong type is rejected")
}
