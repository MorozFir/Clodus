package config_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/config"
)

type limits struct {
	Depth int `yaml:"depth"`
}

type searchSection struct {
	MaxResults int    `yaml:"max_results"`
	Endpoint   string `yaml:"endpoint"`
	Verbose    bool   `yaml:"verbose"`
	Limits     limits `yaml:"limits"`
}

type providerSection struct {
	Model  string            `yaml:"model"`
	APIKey config.Credential `yaml:"api_key"`
}

func searchDefaults() searchSection {
	return searchSection{MaxResults: 5, Endpoint: "https://default.invalid", Verbose: true, Limits: limits{Depth: 2}}
}

// EN: writeConfig stores the YAML text in a temporary file and returns its path.
// RU: writeConfig сохраняет YAML-текст во временный файл и возвращает его путь.
func writeConfig(t *testing.T, body string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), ".clodus", "config.yaml")
	require.NoError(t, os.MkdirAll(filepath.Dir(path), 0o700))
	require.NoError(t, os.WriteFile(path, []byte(body), 0o600))
	return path
}

func TestSection_DecodesWithDefaults(t *testing.T) {
	tests := []struct {
		name string
		yaml string
		want searchSection
	}{
		{
			name: "partial section keeps defaults for absent keys",
			yaml: "search:\n  max_results: 7\n",
			want: searchSection{MaxResults: 7, Endpoint: "https://default.invalid", Verbose: true, Limits: limits{Depth: 2}},
		},
		{
			name: "explicit values override defaults including false",
			yaml: "search:\n  max_results: 9\n  endpoint: https://custom.invalid\n  verbose: false\n  limits:\n    depth: 4\n",
			want: searchSection{MaxResults: 9, Endpoint: "https://custom.invalid", Verbose: false, Limits: limits{Depth: 4}},
		},
		{
			name: "absent section yields defaults",
			yaml: "other:\n  x: 1\n",
			want: searchDefaults(),
		},
		{
			name: "empty file yields defaults",
			yaml: "",
			want: searchDefaults(),
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			cfg, err := config.Load(writeConfig(t, tt.yaml))
			require.NoError(t, err)

			got, err := config.Section(cfg, "search", searchDefaults())

			require.NoError(t, err)
			assert.Equal(t, tt.want, got)
		})
	}
}

func TestSection_RejectsUnknownKeyWithPath(t *testing.T) {
	tests := []struct {
		name     string
		yaml     string
		wantPath string
	}{
		{"top level key of the section", "search:\n  max_result: 7\n", "search.max_result"},
		{"nested key", "search:\n  limits:\n    bogus: 1\n", "search.limits.bogus"},
		{"known key next to unknown key", "search:\n  max_results: 3\n  extra: x\n", "search.extra"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			cfg, err := config.Load(writeConfig(t, tt.yaml))
			require.NoError(t, err)

			_, err = config.Section(cfg, "search", searchDefaults())

			require.Error(t, err)
			assert.Contains(t, err.Error(), tt.wantPath)
		})
	}
}

func TestSection_DecodesCredentialReference(t *testing.T) {
	cfg, err := config.Load(writeConfig(t, "provider:\n  model: small\n  api_key: cred:anthropic-key\n"))
	require.NoError(t, err)

	got, err := config.Section(cfg, "provider", providerSection{Model: "default"})

	require.NoError(t, err)
	assert.Equal(t, "small", got.Model)
	assert.Equal(t, config.Credential("anthropic-key"), got.APIKey, "the reference name without the cred: prefix")
}

func TestLoad_LiteralCredentialFails(t *testing.T) {
	const literal = "sk-live-0123456789"
	path := writeConfig(t, "provider:\n  model: small\n  api_key: "+literal+"\n")

	// EN: Fields typed as credential are known only to the section type, so the failure
	// EN: may surface in Load or in Section; either way it must name the field and hide the value.
	// RU: Поля типа credential известны только типу секции, поэтому ошибка может возникнуть
	// RU: в Load или в Section; в любом случае она называет поле и скрывает значение.
	cfg, err := config.Load(path)
	if err == nil {
		_, err = config.Section(cfg, "provider", providerSection{})
	}

	require.Error(t, err)
	assert.Contains(t, err.Error(), "provider.api_key")
	assert.NotContains(t, err.Error(), literal)
}

func TestLoad_MissingFileYieldsEmptyConfig(t *testing.T) {
	cfg, err := config.Load(filepath.Join(t.TempDir(), "absent", "config.yaml"))
	require.NoError(t, err)
	require.NotNil(t, cfg)

	got, err := config.Section(cfg, "search", searchDefaults())

	require.NoError(t, err)
	assert.Equal(t, searchDefaults(), got)
}

func TestLoad_MalformedYAMLNamesFile(t *testing.T) {
	path := writeConfig(t, "search: [unclosed\n")

	cfg, err := config.Load(path)

	require.Error(t, err)
	assert.Nil(t, cfg)
	assert.Contains(t, err.Error(), path)
}
