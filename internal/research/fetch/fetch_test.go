package fetch_test

import (
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: TestMain sets proxy variables for the whole package so that a fetcher which honours them is caught.
// RU: TestMain задает переменные прокси для всего пакета, чтобы поймать загрузчик, который их учитывает.
func TestMain(m *testing.M) {
	for _, name := range []string{"HTTP_PROXY", "http_proxy", "HTTPS_PROXY", "https_proxy", "ALL_PROXY", "all_proxy"} {
		_ = os.Setenv(name, "http://127.0.0.1:1")
	}
	_ = os.Unsetenv("NO_PROXY")
	_ = os.Unsetenv("no_proxy")
	os.Exit(m.Run())
}

func limits() rconfig.FetchSettings {
	return rconfig.FetchSettings{MaxBytes: 1 << 20, TimeoutSeconds: 5, MaxRedirects: 5}
}

func fetchCtx(t *testing.T) context.Context {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	t.Cleanup(cancel)
	return ctx
}

func newServer(t *testing.T, h http.Handler) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(h)
	t.Cleanup(srv.Close)
	return srv
}

func fixture(t *testing.T, name string) []byte {
	t.Helper()
	data, err := os.ReadFile("testdata/" + name)
	require.NoError(t, err)
	return data
}

func staticHandler(contentType string, body []byte) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", contentType)
		_, _ = w.Write(body)
	}
}

// EN: fetcherFor builds a fetcher that may connect to the given test servers only.
// RU: fetcherFor строит загрузчик, которому разрешено подключаться только к заданным тестовым серверам.
func fetcherFor(settings rconfig.FetchSettings, servers ...*httptest.Server) *fetch.Fetcher {
	return fetch.New(settings, fetch.WithPolicy(testutil.AllowServers(servers...)), fetch.WithClock(testutil.FixedClock()))
}

func hashOf(text string) string {
	sum := sha256.Sum256([]byte(text))
	return hex.EncodeToString(sum[:])
}

func TestFetch_HTMLReturnsMainContentTitleFinalURLHashAndFlag(t *testing.T) {
	srv := newServer(t, staticHandler("text/html; charset=utf-8", fixture(t, "article.html")))
	target := srv.URL + "/articles/queues"

	page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), target)

	require.NoError(t, err)
	assert.Equal(t, fetch.StatusOK, page.Status)
	assert.Equal(t, "ok", page.Status)
	assert.Equal(t, "Designing Resilient Queues", page.Title)
	assert.Equal(t, target, page.URL)
	assert.Equal(t, target, page.FinalURL)
	assert.Contains(t, page.ContentType, "text/html")
	assert.Contains(t, page.Text, "dead-letter queue")
	assert.Contains(t, page.Text, "age of the oldest message")
	assert.Contains(t, page.Text, "Exponential back-off with jitter")
	for _, noise := range []string{"Pricing and plans", "Sign in to your account", "Cookie preferences", "Copyright 2026", "We are hiring"} {
		assert.NotContains(t, page.Text, noise, "navigation, banner and footer text is not main content")
	}
	assert.Equal(t, hashOf(page.Text), page.ContentHash, "the hash is the hex SHA-256 of the normalized text")
	assert.False(t, page.Truncated)
	assert.True(t, page.Complete)
	assert.Equal(t, testutil.FixedNow, page.FetchedAt)
	assert.Equal(t, strings.TrimSpace(page.Text), page.Text, "the text has no leading or trailing whitespace")
	assert.NotContains(t, page.Text, "  ", "runs of spaces are collapsed")
	assert.NotContains(t, page.Text, "\t")
}

func TestFetch_HTMLWithMultibyteText(t *testing.T) {
	srv := newServer(t, staticHandler("text/html; charset=utf-8", fixture(t, "multibyte.html")))

	page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL+"/ru")

	require.NoError(t, err)
	assert.Equal(t, "Очереди сообщений и повторные попытки", page.Title)
	assert.Contains(t, page.Text, "Идемпотентность обработчиков")
	assert.Contains(t, page.Text, "日本語")
	assert.Contains(t, page.Text, "🚀")
	assert.True(t, utf8.ValidString(page.Text))
}

func TestFetch_FollowsRedirectsAndReportsFinalURL(t *testing.T) {
	final := newServer(t, staticHandler("text/html; charset=utf-8", fixture(t, "redirect-target.html")))
	start := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/old":
			http.Redirect(w, r, "/moved", http.StatusMovedPermanently)
		case "/moved":
			http.Redirect(w, r, final.URL+"/new/location", http.StatusFound)
		default:
			http.NotFound(w, r)
		}
	}))

	page, err := fetcherFor(limits(), start, final).Fetch(fetchCtx(t), start.URL+"/old")

	require.NoError(t, err)
	assert.Equal(t, start.URL+"/old", page.URL, "URL is the requested address")
	assert.Equal(t, final.URL+"/new/location", page.FinalURL, "FinalURL is the address after every redirect")
	assert.Equal(t, "Moved Documentation Page", page.Title)
	assert.Contains(t, page.Text, "permanent redirect")
}

func TestFetch_PlainText(t *testing.T) {
	srv := newServer(t, staticHandler("text/plain; charset=utf-8", []byte("first line\nsecond line")))

	page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL+"/notes.txt")

	require.NoError(t, err)
	assert.Equal(t, fetch.StatusOK, page.Status)
	assert.Equal(t, "first line\nsecond line", page.Text)
	assert.Empty(t, page.Title)
	assert.Equal(t, hashOf(page.Text), page.ContentHash)
	assert.True(t, page.Complete)
}

func TestFetch_SendsGetRequest(t *testing.T) {
	var method atomic.Value
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		method.Store(r.Method)
		w.Header().Set("Content-Type", "text/plain")
		_, _ = io.WriteString(w, "ok")
	}))

	page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

	require.NoError(t, err)
	assert.Equal(t, "ok", page.Text)
	assert.Equal(t, http.MethodGet, method.Load())
}

func TestFetch_HTTPErrorStatus(t *testing.T) {
	for _, status := range []int{http.StatusForbidden, http.StatusNotFound, http.StatusTooManyRequests, http.StatusInternalServerError} {
		t.Run(fmt.Sprint(status), func(t *testing.T) {
			srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				w.Header().Set("Content-Type", "text/html")
				w.WriteHeader(status)
				_, _ = io.WriteString(w, "<html><body><p>error page that must not be returned as content</p></body></html>")
			}))

			page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL+"/missing")

			require.ErrorIs(t, err, fetch.ErrHTTPStatus)
			assert.Contains(t, err.Error(), fmt.Sprint(status))
			assert.Empty(t, page.Text)
		})
	}
}

func TestFetch_RejectsNonHTTPSchemes(t *testing.T) {
	urls := []string{
		"file:///etc/passwd",
		"ftp://example.test/file.txt",
		"gopher://example.test/",
		"javascript:alert(1)",
		"data:text/html,<p>x</p>",
		"http:///no-host",
		"https://",
		"",
		"example.test/without-scheme",
		"://missing-scheme",
		"http://[::1",
	}
	for _, raw := range urls {
		t.Run(raw, func(t *testing.T) {
			_, err := fetch.New(limits()).Fetch(fetchCtx(t), raw)

			require.ErrorIs(t, err, fetch.ErrScheme)
		})
	}
}

func TestFetch_RejectsPrivateAddresses(t *testing.T) {
	hosts := []string{
		"127.0.0.1", "127.8.9.10", "10.1.2.3", "172.16.0.9", "172.31.255.254", "192.168.1.1",
		"169.254.169.254", "169.254.10.10", "0.0.0.0", "224.0.0.1", "100.64.0.1", "198.18.0.1", "192.0.2.1",
		"[::1]", "[::]", "[fd00::1]", "[fe80::1]", "[ff02::1]", "[2001:db8::1]",
		"[::ffff:127.0.0.1]", "[::ffff:10.0.0.1]", "[::ffff:169.254.169.254]", "[::ffff:192.168.1.1]",
	}
	for _, host := range hosts {
		t.Run(host, func(t *testing.T) {
			_, err := fetch.New(limits()).Fetch(fetchCtx(t), "http://"+host+":8080/path")

			require.ErrorIs(t, err, fetch.ErrPrivateAddress)
			assert.NotErrorIs(t, err, fetch.ErrScheme)
		})
	}
}

func TestFetch_DefaultPolicyDoesNotReachLoopbackServer(t *testing.T) {
	var hits atomic.Int32
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		hits.Add(1)
		_, _ = io.WriteString(w, "internal")
	}))

	_, err := fetch.New(limits()).Fetch(fetchCtx(t), srv.URL+"/internal")

	require.ErrorIs(t, err, fetch.ErrPrivateAddress)
	assert.Zero(t, hits.Load(), "the request never reaches the server")
}

func TestFetch_RejectsRedirectToPrivateAddress(t *testing.T) {
	var internalHits atomic.Int32
	internal := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		internalHits.Add(1)
		_, _ = io.WriteString(w, "secret")
	}))
	targets := map[string]string{
		"private ipv4":         "http://10.0.0.5/secret",
		"metadata":             "http://169.254.169.254/latest/meta-data/",
		"ipv6 loopback":        "http://[::1]:8080/",
		"loopback test server": internal.URL + "/secret",
	}
	for name, target := range targets {
		t.Run(name, func(t *testing.T) {
			public := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				http.Redirect(w, r, target, http.StatusFound)
			}))

			_, err := fetcherFor(limits(), public).Fetch(fetchCtx(t), public.URL+"/start")

			require.ErrorIs(t, err, fetch.ErrPrivateAddress)
			assert.Zero(t, internalHits.Load(), "the redirect target is never contacted")
		})
	}
}

func TestFetch_RejectsRedirectToNonHTTPScheme(t *testing.T) {
	for _, target := range []string{"file:///etc/passwd", "ftp://example.test/file", "gopher://example.test/", "javascript:alert(1)"} {
		t.Run(target, func(t *testing.T) {
			srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				http.Redirect(w, r, target, http.StatusFound)
			}))

			_, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL+"/start")

			require.ErrorIs(t, err, fetch.ErrScheme)
		})
	}
}

func TestFetch_RedirectLimit(t *testing.T) {
	var hits atomic.Int32
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		var remaining int
		_, _ = fmt.Sscanf(r.URL.Path, "/chain/%d", &remaining)
		if r.URL.Path == "/loop" {
			http.Redirect(w, r, "/loop", http.StatusFound)
			return
		}
		if remaining > 0 {
			http.Redirect(w, r, fmt.Sprintf("/chain/%d", remaining-1), http.StatusFound)
			return
		}
		w.Header().Set("Content-Type", "text/plain")
		_, _ = io.WriteString(w, "arrived")
	}))
	settings := limits()
	settings.MaxRedirects = 3

	t.Run("chain of exactly the limit is followed", func(t *testing.T) {
		page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL+"/chain/3")

		require.NoError(t, err)
		assert.Equal(t, "arrived", page.Text)
		assert.Equal(t, srv.URL+"/chain/0", page.FinalURL)
	})
	t.Run("chain longer than the limit fails", func(t *testing.T) {
		_, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL+"/chain/4")

		require.ErrorIs(t, err, fetch.ErrTooManyRedirects)
	})
	t.Run("endless loop stops at the limit", func(t *testing.T) {
		hits.Store(0)

		_, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL+"/loop")

		require.ErrorIs(t, err, fetch.ErrTooManyRedirects)
		assert.LessOrEqual(t, hits.Load(), int32(settings.MaxRedirects+1), "no request beyond the limit")
	})
}

func TestFetch_IgnoresProxyEnvironment(t *testing.T) {
	tests := []struct {
		name string
		url  string
		want string
	}{
		{"http", "http://192.0.2.1/page", "192.0.2.1:80"},
		{"https", "https://192.0.2.1/page", "192.0.2.1:443"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			policy := &testutil.RecordingPolicy{}

			_, err := fetch.New(limits(), fetch.WithPolicy(policy)).Fetch(fetchCtx(t), tt.url)

			require.ErrorIs(t, err, fetch.ErrPrivateAddress, "the recording policy denies every address")
			seen := policy.Seen()
			require.NotEmpty(t, seen, "the policy is asked about the dialled address")
			want := netip.MustParseAddrPort(tt.want)
			for _, got := range seen {
				assert.Equal(t, want, got, "the fetcher dials the target itself, not the proxy named in the environment")
			}
		})
	}
}

func TestFetch_PDFIsUnsupportedContentWithType(t *testing.T) {
	srv := newServer(t, staticHandler("application/pdf", fixture(t, "sample.pdf")))

	page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL+"/paper.pdf")

	require.NoError(t, err)
	assert.Equal(t, fetch.StatusUnsupportedContent, page.Status)
	assert.Equal(t, "unsupported-content", page.Status)
	assert.Equal(t, "application/pdf", page.ContentType)
	assert.Empty(t, page.Text)
	assert.Equal(t, srv.URL+"/paper.pdf", page.FinalURL)
}

func TestFetch_BinaryContentTypeUnsupported(t *testing.T) {
	for _, contentType := range []string{"image/png", "application/octet-stream", "application/zip"} {
		t.Run(contentType, func(t *testing.T) {
			srv := newServer(t, staticHandler(contentType, []byte{0x89, 0x50, 0x4e, 0x47, 0x00, 0x01}))

			page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL+"/blob")

			require.NoError(t, err)
			assert.Equal(t, "unsupported-content", page.Status)
			assert.Equal(t, contentType, page.ContentType)
			assert.Empty(t, page.Text)
		})
	}
}

func TestFetch_TruncatesAtLimitAndSetsFlag(t *testing.T) {
	tests := []struct {
		name          string
		body          string
		limit         int
		wantText      string
		wantTruncated bool
	}{
		{"longer than the limit", strings.Repeat("a", 25), 10, strings.Repeat("a", 10), true},
		{"one byte over", strings.Repeat("b", 11), 10, strings.Repeat("b", 10), true},
		{"exactly the limit", strings.Repeat("c", 10), 10, strings.Repeat("c", 10), false},
		{"shorter than the limit", "short", 10, "short", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			srv := newServer(t, staticHandler("text/plain", []byte(tt.body)))
			settings := limits()
			settings.MaxBytes = tt.limit

			page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.Equal(t, tt.wantText, page.Text)
			assert.Equal(t, tt.wantTruncated, page.Truncated)
		})
	}
}

func TestFetch_TruncatesLargeHTML(t *testing.T) {
	srv := newServer(t, staticHandler("text/html; charset=utf-8", fixture(t, "large.html")))

	t.Run("under the limit", func(t *testing.T) {
		page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

		require.NoError(t, err)
		assert.False(t, page.Truncated)
		assert.Contains(t, page.Text, "Section 40 discusses")
	})
	t.Run("over the limit", func(t *testing.T) {
		settings := limits()
		settings.MaxBytes = 4096

		page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

		require.NoError(t, err)
		assert.True(t, page.Truncated)
		assert.Equal(t, fetch.StatusOK, page.Status)
		assert.Contains(t, page.Text, "Section 1 discusses")
		assert.NotContains(t, page.Text, "Section 40 discusses")
		assert.LessOrEqual(t, len(page.Text), 4096)
	})
}

func TestFetch_TruncationKeepsUTF8(t *testing.T) {
	body := strings.Repeat("aé日🚀", 12)
	srv := newServer(t, staticHandler("text/plain; charset=utf-8", []byte(body)))
	for limit := 1; limit <= 24; limit++ {
		t.Run(fmt.Sprintf("limit %d", limit), func(t *testing.T) {
			settings := limits()
			settings.MaxBytes = limit

			page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.True(t, page.Truncated)
			assert.True(t, utf8.ValidString(page.Text), "the cut falls on a rune boundary: %q", page.Text)
			assert.LessOrEqual(t, len(page.Text), limit)
			assert.GreaterOrEqual(t, len(page.Text), limit-(utf8.UTFMax-1), "at most one partial rune is dropped")
			assert.True(t, strings.HasPrefix(body, page.Text))
		})
	}
}

func TestFetch_LimitAppliesToDecodedGzipBody(t *testing.T) {
	decoded := bytes.Repeat([]byte("x"), 1<<20)
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		if !strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
			_, _ = w.Write(decoded)
			return
		}
		w.Header().Set("Content-Encoding", "gzip")
		gz := gzip.NewWriter(w)
		_, _ = gz.Write(decoded)
		_ = gz.Close()
	}))
	settings := limits()
	settings.MaxBytes = 5000

	page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

	require.NoError(t, err)
	assert.True(t, page.Truncated, "the compressed body is far below the limit, the decoded body is above it")
	assert.Len(t, page.Text, 5000)
}

func TestFetch_StopsReadingAnEndlessBody(t *testing.T) {
	chunk := bytes.Repeat([]byte("y"), 32*1024)
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		for written := 0; written < 256<<20; written += len(chunk) {
			if _, err := w.Write(chunk); err != nil || r.Context().Err() != nil {
				return
			}
		}
	}))
	settings := limits()
	settings.MaxBytes = 1000
	started := time.Now()

	page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

	require.NoError(t, err)
	assert.True(t, page.Truncated)
	assert.Len(t, page.Text, 1000)
	assert.Less(t, time.Since(started), 5*time.Second)
}

func TestFetch_NetworkFailures(t *testing.T) {
	t.Run("server that went away", func(t *testing.T) {
		srv := httptest.NewServer(staticHandler("text/plain", []byte("alive")))
		fetcher := fetcherFor(limits(), srv)
		first, err := fetcher.Fetch(fetchCtx(t), srv.URL)
		require.NoError(t, err)
		require.Equal(t, "alive", first.Text)
		srv.Close()

		_, err = fetcher.Fetch(fetchCtx(t), srv.URL)

		require.Error(t, err)
		assert.NotErrorIs(t, err, fetch.ErrPrivateAddress)
		assert.NotErrorIs(t, err, fetch.ErrHTTPStatus)
		assert.NotErrorIs(t, err, fetch.ErrScheme)
	})
	t.Run("body shorter than announced", func(t *testing.T) {
		srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "text/plain")
			if r.URL.Path == "/broken" {
				w.Header().Set("Content-Length", "100")
				_, _ = io.WriteString(w, "only ten b")
				return
			}
			_, _ = io.WriteString(w, "complete")
		}))
		fetcher := fetcherFor(limits(), srv)
		good, err := fetcher.Fetch(fetchCtx(t), srv.URL+"/good")
		require.NoError(t, err)
		require.Equal(t, "complete", good.Text)

		page, err := fetcher.Fetch(fetchCtx(t), srv.URL+"/broken")

		require.Error(t, err)
		assert.False(t, page.Complete)
	})
	t.Run("server slower than the fetch timeout", func(t *testing.T) {
		srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/slow" {
				select {
				case <-r.Context().Done():
				case <-time.After(5 * time.Second):
				}
				return
			}
			w.Header().Set("Content-Type", "text/plain")
			_, _ = io.WriteString(w, "fast")
		}))
		settings := limits()
		settings.TimeoutSeconds = 1
		fetcher := fetcherFor(settings, srv)
		fast, err := fetcher.Fetch(fetchCtx(t), srv.URL+"/fast")
		require.NoError(t, err)
		require.Equal(t, "fast", fast.Text)
		started := time.Now()

		_, err = fetcher.Fetch(fetchCtx(t), srv.URL+"/slow")

		require.ErrorIs(t, err, context.DeadlineExceeded)
		assert.Less(t, time.Since(started), 4*time.Second)
	})
}

func TestFetch_CancelledAfterBodyReadReportsCompletePage(t *testing.T) {
	ctx, cancel := context.WithCancel(fetchCtx(t))
	transport := testutil.RoundTripFunc(func(req *http.Request) (*http.Response, error) {
		body := testutil.NewEOFHookBody("whole body of the page", cancel)
		return testutil.Response(req, "text/plain", body), nil
	})

	page, err := fetch.New(limits(), fetch.WithTransport(transport), fetch.WithClock(testutil.FixedClock())).Fetch(ctx, "https://docs.example.test/page")

	assert.True(t, err == nil || errors.Is(err, context.Canceled), "the cancellation may be reported, got %v", err)
	assert.True(t, page.Complete, "the whole body was read before the cancellation")
	assert.Equal(t, "whole body of the page", page.Text)
	assert.Equal(t, hashOf("whole body of the page"), page.ContentHash)
}

func TestFetch_CancelledMidTransferReturnsContextError(t *testing.T) {
	ctx, cancel := context.WithCancel(fetchCtx(t))
	transport := testutil.RoundTripFunc(func(req *http.Request) (*http.Response, error) {
		return testutil.Response(req, "text/plain", testutil.NewStallingBody(req.Context(), cancel)), nil
	})

	page, err := fetch.New(limits(), fetch.WithTransport(transport)).Fetch(ctx, "https://docs.example.test/page")

	require.ErrorIs(t, err, context.Canceled)
	assert.False(t, page.Complete)
}

func TestFetch_TransportDoubleServesRedirectsUnderSchemeCheck(t *testing.T) {
	transport := testutil.RoundTripFunc(func(req *http.Request) (*http.Response, error) {
		switch req.URL.Path {
		case "/start":
			resp := testutil.Response(req, "text/plain", io.NopCloser(strings.NewReader("")))
			resp.StatusCode = http.StatusFound
			resp.Status = "302 Found"
			resp.Header.Set("Location", "file:///etc/passwd")
			return resp, nil
		default:
			return testutil.Response(req, "text/plain", io.NopCloser(strings.NewReader("plain"))), nil
		}
	})
	fetcher := fetch.New(limits(), fetch.WithTransport(transport))

	ok, err := fetcher.Fetch(fetchCtx(t), "https://docs.example.test/other")
	require.NoError(t, err)
	require.Equal(t, "plain", ok.Text)

	_, err = fetcher.Fetch(fetchCtx(t), "https://docs.example.test/start")

	require.ErrorIs(t, err, fetch.ErrScheme)
}
