package config_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	appconfig "github.com/MorozFir/clodus/internal/config"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: load writes the YAML text to a temporary file and loads it as the clodus configuration.
// RU: load записывает YAML-текст во временный файл и загружает его как конфигурацию clodus.
func load(t *testing.T, body string) *appconfig.Config {
	t.Helper()
	path := filepath.Join(t.TempDir(), ".clodus", "config.yaml")
	require.NoError(t, os.MkdirAll(filepath.Dir(path), 0o700))
	require.NoError(t, os.WriteFile(path, []byte(body), 0o600))
	cfg, err := appconfig.Load(path)
	require.NoError(t, err)
	return cfg
}

func TestLoad_DefaultsAndOverrides(t *testing.T) {
	defaults := rconfig.Settings{
		TimeoutSeconds: 20,
		Fetch:          rconfig.FetchSettings{MaxBytes: 2 * 1024 * 1024, TimeoutSeconds: 15, MaxRedirects: 5},
	}
	tests := []struct {
		name string
		yaml string
		want rconfig.Settings
	}{
		{name: "absent section gives defaults", yaml: "other:\n  x: 1\n", want: defaults},
		{name: "empty file gives defaults", yaml: "", want: defaults},
		{
			name: "partial override keeps other defaults",
			yaml: "research:\n  providers: [alpha, beta]\n  timeout_seconds: 7\n",
			want: rconfig.Settings{
				Providers:      []string{"alpha", "beta"},
				TimeoutSeconds: 7,
				Fetch:          defaults.Fetch,
			},
		},
		{
			name: "order and fetch limits",
			yaml: "research:\n  providers: [alpha, beta]\n  order:\n    web: [beta, alpha]\n    docs: [alpha]\n  fetch:\n    max_bytes: 1000\n    max_redirects: 2\n",
			want: rconfig.Settings{
				Providers:      []string{"alpha", "beta"},
				Order:          map[string][]string{"web": {"beta", "alpha"}, "docs": {"alpha"}},
				TimeoutSeconds: 20,
				Fetch:          rconfig.FetchSettings{MaxBytes: 1000, TimeoutSeconds: 15, MaxRedirects: 2},
			},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := rconfig.Load(load(t, tt.yaml))

			require.NoError(t, err)
			assert.Equal(t, tt.want.Providers, got.Providers)
			assert.Equal(t, tt.want.Order, got.Order)
			assert.Equal(t, tt.want.TimeoutSeconds, got.TimeoutSeconds)
			assert.Equal(t, tt.want.Fetch, got.Fetch)
		})
	}
}

func TestLoad_NilConfigGivesDefaults(t *testing.T) {
	got, err := rconfig.Load(nil)

	require.NoError(t, err)
	assert.Empty(t, got.Providers)
	assert.Equal(t, 20, got.TimeoutSeconds)
	assert.Equal(t, 2*1024*1024, got.Fetch.MaxBytes)
}

func TestLoad_UnknownKeyNamesPath(t *testing.T) {
	tests := []struct {
		name     string
		yaml     string
		wantPath string
	}{
		{name: "top level key", yaml: "research:\n  bogus: 1\n", wantPath: "research.bogus"},
		{name: "nested key", yaml: "research:\n  fetch:\n    max_byte: 10\n", wantPath: "research.fetch.max_byte"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := rconfig.Load(load(t, tt.yaml))

			require.ErrorIs(t, err, appconfig.ErrUnknownKey)
			assert.Contains(t, err.Error(), tt.wantPath)
		})
	}
}
