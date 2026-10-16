package config_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	appconfig "github.com/MorozFir/clodus/internal/config"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: The keys of research.searxng reach Settings.SearXNG.
// RU: Ключи research.searxng попадают в Settings.SearXNG.
func TestLoad_SearXNGKeysAreDecoded(t *testing.T) {
	got, err := rconfig.Load(load(t, `research:
  providers: [searxng]
  searxng:
    base_url: http://10.1.2.3:8888
    allow_public: true
    timeout_seconds: 7
`))

	require.NoError(t, err)
	assert.Equal(t, rconfig.SearXNGSettings{BaseURL: "http://10.1.2.3:8888", AllowPublic: true, TimeoutSeconds: 7}, got.SearXNG)
	assert.Equal(t, []string{"searxng"}, got.Providers, "other keys of the section are unaffected")
}

// EN: An absent key keeps its default: the loopback URL, no public hosts, provider timeout.
// RU: Отсутствующий ключ сохраняет значение по умолчанию: loopback-адрес, без публичных хостов, таймаут провайдера.
func TestLoad_SearXNGDefaultsWhenAbsent(t *testing.T) {
	want := rconfig.SearXNGSettings{BaseURL: "http://127.0.0.1:18080", AllowPublic: false, TimeoutSeconds: 0}

	t.Run("no searxng key", func(t *testing.T) {
		got, err := rconfig.Load(load(t, "research:\n  providers: [arxiv]\n"))

		require.NoError(t, err)
		assert.Equal(t, want, got.SearXNG)
		assert.Equal(t, "http://127.0.0.1:18080", rconfig.DefaultSearXNGURL)
	})
	t.Run("searxng without base url", func(t *testing.T) {
		got, err := rconfig.Load(load(t, "research:\n  searxng:\n    timeout_seconds: 4\n"))

		require.NoError(t, err)
		assert.Equal(t, rconfig.SearXNGSettings{BaseURL: "http://127.0.0.1:18080", TimeoutSeconds: 4}, got.SearXNG)
	})
}

// EN: An unknown key inside research.searxng is rejected by the strict decoder and named in the error.
// RU: Неизвестный ключ внутри research.searxng отклоняется строгим декодером и назван в ошибке.
func TestLoad_UnknownKeyInSearXNGIsRejected(t *testing.T) {
	_, err := rconfig.Load(load(t, "research:\n  searxng:\n    base_url: http://127.0.0.1:18080\n    bogus: 1\n"))

	require.ErrorIs(t, err, appconfig.ErrUnknownKey)
	assert.Contains(t, err.Error(), "research.searxng.bogus")
}
