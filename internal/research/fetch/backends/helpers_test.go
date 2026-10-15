package backends_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch/backends"
)

// EN: fixture reads a recorded response from testdata.
// RU: fixture читает записанный ответ из testdata.
func fixture(t testing.TB, name string) []byte {
	t.Helper()
	data, err := os.ReadFile(filepath.Join("testdata", name))
	require.NoError(t, err)
	return data
}

// EN: serveJSON answers every request with the body and a JSON content type.
// RU: serveJSON отвечает на каждый запрос телом с типом содержимого JSON.
func serveJSON(body []byte) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write(body)
	}
}

// EN: serveStatus answers every request with the status code and the body.
// RU: serveStatus отвечает на каждый запрос кодом статуса и телом.
func serveStatus(code int, body string) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(code)
		_, _ = w.Write([]byte(body))
	}
}

// EN: newServer starts a loopback server that is closed when the test ends.
// RU: newServer запускает сервер на loopback, закрываемый по окончании теста.
func newServer(t testing.TB, h http.Handler) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(h)
	t.Cleanup(srv.Close)
	return srv
}

// EN: newProvider builds a provider over the base URL.
// RU: newProvider строит провайдера над базовым URL.
func newProvider(t testing.TB, baseURL string) *backends.SearXNG {
	t.Helper()
	p, err := backends.NewSearXNG(backends.SearXNGSettings{BaseURL: baseURL, TimeoutSeconds: 5})
	require.NoError(t, err)
	require.NotNil(t, p)
	return p
}

// EN: closedURL returns the base URL of a loopback port that refuses connections.
// RU: closedURL возвращает базовый URL порта loopback, отклоняющего соединения.
func closedURL(t testing.TB) string {
	t.Helper()
	srv := httptest.NewServer(http.NotFoundHandler())
	url := srv.URL
	srv.Close()
	return url
}

// EN: testCtx returns a context bounded by a few seconds.
// RU: testCtx возвращает контекст, ограниченный несколькими секундами.
func testCtx(t testing.TB) context.Context {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	t.Cleanup(cancel)
	return ctx
}
