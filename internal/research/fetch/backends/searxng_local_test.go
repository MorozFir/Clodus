package backends_test

import (
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: Public literal addresses are refused by default.
// RU: Публичные адреса-литералы по умолчанию отклоняются.
func TestNewSearXNG_RejectsPublicLiteralIP(t *testing.T) {
	for _, base := range []string{
		"http://8.8.8.8:8080",
		"https://1.1.1.1",
		"http://172.32.0.1:8080",
		"http://[2606:4700:4700::1111]:8080",
		"http://[::ffff:8.8.8.8]:8080",
	} {
		t.Run(base, func(t *testing.T) {
			p, err := backends.NewSearXNG(backends.SearXNGSettings{BaseURL: base})

			require.Error(t, err)
			assert.ErrorIs(t, err, backends.ErrNotLocal)
			assert.Nil(t, p)
		})
	}
}

// EN: Loopback and private-network addresses are accepted by default.
// RU: Адреса loopback и частных сетей принимаются по умолчанию.
func TestNewSearXNG_AcceptsLoopbackAndPrivate(t *testing.T) {
	for _, base := range []string{
		"http://127.0.0.1:8080",
		"http://[::1]:8080",
		"http://localhost:8080",
		"http://10.1.2.3:8080",
		"http://192.168.1.10:8080/",
		"http://172.16.5.4:8080",
		"https://127.0.0.1:8443/searx",
	} {
		t.Run(base, func(t *testing.T) {
			p, err := backends.NewSearXNG(backends.SearXNGSettings{BaseURL: base})

			require.NoError(t, err)
			require.NotNil(t, p)
			assert.Equal(t, "searxng", p.Descriptor().ID)
		})
	}
}

// EN: AllowPublic lifts the restriction explicitly.
// RU: AllowPublic явно снимает ограничение.
func TestNewSearXNG_AllowPublicLiftsRestriction(t *testing.T) {
	p, err := backends.NewSearXNG(backends.SearXNGSettings{BaseURL: "http://8.8.8.8:8080", AllowPublic: true})

	require.NoError(t, err)
	require.NotNil(t, p)
}

// EN: Schemes other than http and https are refused.
// RU: Схемы, отличные от http и https, отклоняются.
func TestNewSearXNG_RejectsBadScheme(t *testing.T) {
	for _, base := range []string{"ftp://127.0.0.1:21", "file:///etc/passwd", "127.0.0.1:8080", "gopher://localhost"} {
		t.Run(base, func(t *testing.T) {
			p, err := backends.NewSearXNG(backends.SearXNGSettings{BaseURL: base})

			require.Error(t, err)
			assert.ErrorIs(t, err, backends.ErrMisconfigured)
			assert.Nil(t, p)
		})
	}
}

// EN: An empty URL, a URL without host and a URL with credentials are refused, and the error does not echo the credentials.
// RU: Пустой URL, URL без хоста и URL с учетными данными отклоняются, а ошибка не повторяет учетные данные.
func TestNewSearXNG_RejectsEmptyAndUserinfo(t *testing.T) {
	for _, base := range []string{"", "   ", "http://", "http://user:hunter2@127.0.0.1:8080"} {
		t.Run(base, func(t *testing.T) {
			p, err := backends.NewSearXNG(backends.SearXNGSettings{BaseURL: base})

			require.Error(t, err)
			assert.ErrorIs(t, err, backends.ErrMisconfigured)
			assert.NotContains(t, err.Error(), "hunter2")
			assert.Nil(t, p)
		})
	}
}

// EN: A redirect from the backend is not followed: the target is never contacted and the call fails.
// RU: Редирект от бэкенда не выполняется: целевой сервер не получает запросов, вызов завершается ошибкой.
func TestSearXNG_RedirectIsNotFollowed(t *testing.T) {
	var targetHits atomic.Int32
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		targetHits.Add(1)
		serveJSON(fixture(t, "search_success.json"))(w, r)
	}))
	t.Cleanup(target.Close)
	redirector := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, target.URL+"/search?format=json", http.StatusFound)
	}))
	p := newProvider(t, redirector.URL)

	resp, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q", Limit: 5})

	require.Error(t, err)
	assert.NotErrorIs(t, err, backends.ErrNotImplemented)
	assert.Empty(t, resp.Items)
	assert.EqualValues(t, 0, targetHits.Load())
}
