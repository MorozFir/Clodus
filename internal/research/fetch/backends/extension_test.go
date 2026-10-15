package backends_test

import (
	"bytes"
	"context"
	"errors"
	"net/http"
	"net/netip"
	"net/url"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: fakeResolver maps host names to prepared addresses without DNS.
// RU: fakeResolver сопоставляет имена хостов подготовленным адресам без DNS.
func fakeResolver(table map[string][]string) backends.Resolver {
	return func(_ context.Context, host string) ([]netip.Addr, error) {
		var out []netip.Addr
		for _, a := range table[host] {
			out = append(out, netip.MustParseAddr(a))
		}
		return out, nil
	}
}

// EN: A final URL with a host name is resolved and refused when any resolved address is not allowed.
// RU: Итоговый URL с именем хоста разрешается и отклоняется, если любой полученный адрес не разрешен.
func TestLocalExtract_FinalURLHostNameResolvingToNonPublicIsRefused(t *testing.T) {
	tests := []struct {
		name  string
		final string
		addrs []string
	}{
		{"loopback", "http://internal.example/a", []string{"127.0.0.1"}},
		{"private", "https://intranet.example:8443/a", []string{"10.1.2.3"}},
		{"metadata", "http://meta.example/", []string{"169.254.169.254"}},
		{"ipv6 loopback", "http://v6.example/", []string{"::1"}},
		{"mapped loopback", "http://mapped.example/", []string{"::ffff:127.0.0.1"}},
		{"mixed public first", "http://mixed.example/", []string{"8.8.8.8", "192.168.0.7"}},
		{"mixed private first", "http://mixed.example/", []string{"10.0.0.1", "8.8.4.4"}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			host := mustHost(t, tt.final)
			f := &stubFetcher{page: fetch.Page{URL: "https://8.8.8.8/start", FinalURL: tt.final, Text: "internal secret", Status: fetch.StatusOK}}
			e := backends.NewLocalExtract(f, backends.WithResolver(fakeResolver(map[string][]string{host: tt.addrs})))

			page, err := e.Extract(testCtx(t), "https://8.8.8.8/start")

			require.Error(t, err)
			assert.ErrorIs(t, err, fetch.ErrPrivateAddress)
			assert.Empty(t, page.Text)
		})
	}
}

// EN: A final URL with a host name whose addresses are all public passes.
// RU: Итоговый URL с именем хоста, все адреса которого публичны, проходит проверку.
func TestLocalExtract_FinalURLHostNameResolvingToPublicPasses(t *testing.T) {
	f := &stubFetcher{page: fetch.Page{URL: "https://8.8.8.8/start", FinalURL: "https://docs.example/page", Text: "public text", Status: fetch.StatusOK}}
	e := backends.NewLocalExtract(f, backends.WithResolver(fakeResolver(map[string][]string{"docs.example": {"8.8.8.8", "1.1.1.1"}})))

	page, err := e.Extract(testCtx(t), "https://8.8.8.8/start")

	require.NoError(t, err)
	assert.Equal(t, "public text", page.Text)
	assert.Equal(t, "https://docs.example/page", page.FinalURL)
}

// EN: With the default resolver the name localhost is refused by the default policy.
// RU: С резолвером по умолчанию имя localhost отклоняется политикой по умолчанию.
func TestLocalExtract_FinalURLLocalhostNameRefusedByDefault(t *testing.T) {
	f := &stubFetcher{page: fetch.Page{URL: "https://8.8.8.8/start", FinalURL: "http://localhost:8080/admin", Text: "internal secret", Status: fetch.StatusOK}}
	e := backends.NewLocalExtract(f)

	page, err := e.Extract(testCtx(t), "https://8.8.8.8/start")

	require.Error(t, err)
	assert.ErrorIs(t, err, fetch.ErrPrivateAddress)
	assert.Empty(t, page.Text)
}

// EN: mustHost returns the host name of the URL.
// RU: mustHost возвращает имя хоста URL.
func mustHost(t testing.TB, raw string) string {
	t.Helper()
	u, err := url.Parse(raw)
	require.NoError(t, err)
	return u.Hostname()
}

// EN: brokenBodies are SearXNG answers whose body cannot be read completely.
// RU: brokenBodies - ответы SearXNG, тело которых нельзя прочитать полностью.
func brokenBodies() map[string]http.HandlerFunc {
	return map[string]http.HandlerFunc{
		"oversized": func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write(append(bytes.Repeat([]byte(" "), 5<<20), []byte(`{"results":[]}`)...))
		},
		"truncated": func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Content-Length", "1000")
			_, _ = w.Write([]byte(`{"results":[`))
			w.(http.Flusher).Flush()
			panic(http.ErrAbortHandler)
		},
		"stalled": func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Content-Length", "1000")
			_, _ = w.Write([]byte(`{"results":[`))
			w.(http.Flusher).Flush()
			select {
			case <-r.Context().Done():
			case <-time.After(5 * time.Second):
			}
		},
	}
}

func newShortProvider(t testing.TB, baseURL string) *backends.SearXNG {
	t.Helper()
	p, err := backends.NewSearXNG(backends.SearXNGSettings{BaseURL: baseURL, TimeoutSeconds: 1})
	require.NoError(t, err)
	return p
}

// EN: An oversized, truncated or timed-out body is a transport failure of Search, not a missing JSON format.
// RU: Слишком большое, обрезанное или не дочитанное по таймауту тело - сбой транспорта Search, а не отсутствие формата JSON.
func TestSearXNG_BrokenBodyIsNotReportedAsBadFormat(t *testing.T) {
	for name, h := range brokenBodies() {
		t.Run(name, func(t *testing.T) {
			srv := newServer(t, h)
			p := newShortProvider(t, srv.URL)

			_, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "go", Limit: 3})

			require.Error(t, err)
			assert.False(t, errors.Is(err, backends.ErrBadResponse), "got: %v", err)
			assert.False(t, errors.Is(err, backends.ErrMisconfigured), "got: %v", err)
		})
	}
}

// EN: Check reports an oversized, truncated or timed-out body as error or unreachable, never as misconfigured.
// RU: Check сообщает о слишком большом, обрезанном или не дочитанном по таймауту теле как error или unreachable, но не misconfigured.
func TestCheck_BrokenBodyIsNotMisconfigured(t *testing.T) {
	for name, h := range brokenBodies() {
		t.Run(name, func(t *testing.T) {
			srv := newServer(t, h)
			p := newShortProvider(t, srv.URL)

			health := p.Check(testCtx(t))

			assert.Contains(t, []string{backends.StatusError, backends.StatusUnreachable}, health.Status)
			assert.NotContains(t, health.Message, "search.formats")
		})
	}
}

// EN: Retry-After seconds that overflow time.Duration are capped to a positive bounded delay.
// RU: Секунды Retry-After, переполняющие time.Duration, ограничиваются положительной конечной задержкой.
func TestSearXNG_429RetryAfterOverflowIsCapped(t *testing.T) {
	for _, secs := range []string{"10000000000", "9223372036854775807", "9223372037"} {
		t.Run(secs, func(t *testing.T) {
			srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				w.Header().Set("Retry-After", secs)
				w.WriteHeader(http.StatusTooManyRequests)
			}))
			p := newProvider(t, srv.URL)

			_, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "go", Limit: 3})

			var limited *provider.RateLimitError
			require.ErrorAs(t, err, &limited)
			assert.Positive(t, limited.RetryAfter, "Retry-After %s seconds", secs)
			assert.LessOrEqual(t, limited.RetryAfter, 24*time.Hour)
		})
	}
}
