package research_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
)

// EN: searxngEntry returns the registry row of the SearXNG provider and whether it exists.
// RU: searxngEntry возвращает строку реестра провайдера SearXNG и признак ее наличия.
func searxngEntry(reg *provider.Registry) (provider.Entry, bool) {
	for _, e := range reg.List() {
		if e.Descriptor.ID == backends.SearXNGID {
			return e, true
		}
	}
	return provider.Entry{}, false
}

// EN: newFakeSearXNG starts a loopback SearXNG that answers every search with one result.
// RU: newFakeSearXNG запускает SearXNG на loopback, отвечающий на каждый поиск одним результатом.
func newFakeSearXNG(t *testing.T) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"results":[{"url":"https://example.org/a","title":"A","content":"snippet"}]}`))
	}))
	t.Cleanup(srv.Close)
	return srv
}

// EN: The SearXNG provider is registered and disabled as not-selected while research.providers does not list it.
// RU: Провайдер SearXNG зарегистрирован и отключен как not-selected, пока research.providers его не перечисляет.
func TestModule_RegistersSearXNGDisabledByDefault(t *testing.T) {
	inTempDir(t, "research:\n  providers: [arxiv]\n")
	var reg *provider.Registry

	start(t, fx.New(graph(fx.Populate(&reg))...))

	entry, found := searxngEntry(reg)
	require.True(t, found, "searxng is in the registry: %v", reg.List())
	assert.False(t, entry.Enabled)
	assert.Equal(t, provider.ReasonNotSelected, entry.Reason)
}

// EN: The default configuration without a searxng key builds the graph and applies the default URL.
// RU: Конфигурация по умолчанию без ключа searxng собирает граф и применяет URL по умолчанию.
func TestModule_DefaultConfigurationBuilds(t *testing.T) {
	t.Run("no configuration file", func(t *testing.T) {
		inTempDir(t, "")
		var reg *provider.Registry
		var bridged backends.SearXNGSettings

		start(t, fx.New(graph(fx.Populate(&reg, &bridged))...))

		_, found := searxngEntry(reg)
		assert.True(t, found, "searxng is in the registry")
		assert.Equal(t, "http://127.0.0.1:18080", bridged.BaseURL)
	})
	t.Run("research section without searxng key", func(t *testing.T) {
		inTempDir(t, "research:\n  providers: [arxiv, deepwiki]\n")
		var reg *provider.Registry
		var bridged backends.SearXNGSettings

		start(t, fx.New(graph(fx.Populate(&reg, &bridged))...))

		_, found := searxngEntry(reg)
		assert.True(t, found, "searxng is in the registry")
		assert.Equal(t, "http://127.0.0.1:18080", bridged.BaseURL)
	})
}

// EN: A selected SearXNG serves a web query through the router.
// RU: Выбранный SearXNG обслуживает запрос класса web через маршрутизатор.
func TestModule_SelectedSearXNGServesWebQuery(t *testing.T) {
	srv := newFakeSearXNG(t)
	inTempDir(t, "research:\n  providers: [searxng]\n  order:\n    web: [searxng]\n  searxng:\n    base_url: "+srv.URL+"\n")
	var rt *router.Router

	start(t, fx.New(graph(fx.Populate(&rt))...))

	res, err := rt.Route(context.Background(), provider.Query{Class: provider.ClassWeb, Text: "q"})
	require.NoError(t, err)
	assert.Equal(t, "searxng", res.ServedBy)
	require.Len(t, res.Items, 1)
	assert.Equal(t, "searxng", res.Items[0].Provider)
	assert.Equal(t, "https://example.org/a", res.Items[0].URL)
}

// EN: An invalid base URL stops the application and the error names research.searxng.base_url.
// RU: Некорректный base_url останавливает приложение, а ошибка называет research.searxng.base_url.
func TestModule_InvalidBaseURLStopsStartupNamingTheKey(t *testing.T) {
	cases := []struct {
		name string
		yaml string
	}{
		{"blank", "research:\n  searxng:\n    base_url: \"   \"\n"},
		{"no scheme", "research:\n  searxng:\n    base_url: \"127.0.0.1:18080\"\n"},
		{"credentials", "research:\n  searxng:\n    base_url: \"http://user:pass@127.0.0.1:18080\"\n"},
		{"public address without allow_public", "research:\n  searxng:\n    base_url: \"http://8.8.8.8:8080\"\n"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			inTempDir(t, tc.yaml)
			var reg *provider.Registry

			app := fx.New(graph(fx.Populate(&reg))...)
			err := app.Err()
			if err == nil {
				err = app.Start(context.Background())
				t.Cleanup(func() { _ = app.Stop(context.Background()) })
			}

			require.Error(t, err, "the application does not start with an invalid base url")
			assert.Contains(t, err.Error(), "research.searxng.base_url")
			assert.NotContains(t, err.Error(), "pass", "credentials of the url are not echoed")
		})
	}
}

// EN: Timeout and allow_public of the configuration reach the SearXNG provider settings unchanged.
// RU: Таймаут и allow_public конфигурации доходят до настроек провайдера SearXNG без изменений.
func TestModule_SettingsBridgeCarriesTimeoutAndAllowPublic(t *testing.T) {
	inTempDir(t, "research:\n  searxng:\n    base_url: http://8.8.8.8:8080\n    allow_public: true\n    timeout_seconds: 7\n")
	var bridged backends.SearXNGSettings

	start(t, fx.New(graph(fx.Populate(&bridged))...))

	assert.Equal(t, backends.SearXNGSettings{BaseURL: "http://8.8.8.8:8080", AllowPublic: true, TimeoutSeconds: 7}, bridged)
}
