package backends_test

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

var (
	_ backends.Extractor   = (*backends.LocalExtract)(nil)
	_ backends.PageFetcher = (*fetch.Fetcher)(nil)
)

// EN: stubFetcher returns a prepared page or error and records the requested URLs.
// RU: stubFetcher возвращает подготовленную страницу или ошибку и записывает запрошенные URL.
type stubFetcher struct {
	page fetch.Page
	err  error
	urls []string
}

func (s *stubFetcher) Fetch(_ context.Context, rawURL string) (fetch.Page, error) {
	s.urls = append(s.urls, rawURL)
	return s.page, s.err
}

// EN: A final URL that points to a non-public address is refused by the policy and no page text is returned.
// RU: Итоговый URL, указывающий на непубличный адрес, отклоняется политикой, текст страницы не возвращается.
func TestLocalExtract_FinalURLFromBackendIsCheckedByPolicy(t *testing.T) {
	for _, final := range []string{
		"http://127.0.0.1:8080/admin",
		"http://10.0.0.5/internal",
		"http://192.168.1.1/",
		"http://169.254.169.254/latest/meta-data",
		"http://[::1]/",
		"http://[::ffff:127.0.0.1]/",
		"https://0.0.0.0/",
	} {
		t.Run(final, func(t *testing.T) {
			f := &stubFetcher{page: fetch.Page{URL: "https://8.8.8.8/start", FinalURL: final, Text: "internal secret", Status: fetch.StatusOK}}
			e := backends.NewLocalExtract(f)

			page, err := e.Extract(testCtx(t), "https://8.8.8.8/start")

			require.Error(t, err)
			assert.ErrorIs(t, err, fetch.ErrPrivateAddress)
			assert.Empty(t, page.Text)
			assert.Equal(t, []string{"https://8.8.8.8/start"}, f.urls)
		})
	}
}

// EN: A final URL with a scheme other than http or https is refused.
// RU: Итоговый URL со схемой, отличной от http и https, отклоняется.
func TestLocalExtract_NonHTTPFinalURLRejected(t *testing.T) {
	for _, final := range []string{"file:///etc/passwd", "ftp://8.8.8.8/a", "gopher://8.8.8.8/", "javascript:alert(1)"} {
		t.Run(final, func(t *testing.T) {
			f := &stubFetcher{page: fetch.Page{URL: "https://8.8.8.8/start", FinalURL: final, Text: "x", Status: fetch.StatusOK}}
			e := backends.NewLocalExtract(f)

			page, err := e.Extract(testCtx(t), "https://8.8.8.8/start")

			require.Error(t, err)
			assert.ErrorIs(t, err, fetch.ErrScheme)
			assert.Empty(t, page.Text)
		})
	}
}

// EN: A public final URL passes and the page keeps every field the fetcher set.
// RU: Публичный итоговый URL проходит, страница сохраняет все поля, заданные загрузчиком.
func TestLocalExtract_AllowedFinalURLPassesAndKeepsFetchFields(t *testing.T) {
	want := fetch.Page{
		URL: "https://8.8.8.8/start", FinalURL: "https://8.4.4.8/moved", Title: "Moved", Text: "body text",
		ContentHash: "abc123", ContentType: "text/html", Status: fetch.StatusOK, Truncated: true, Complete: true,
	}
	f := &stubFetcher{page: want}
	e := backends.NewLocalExtract(f)

	page, err := e.Extract(testCtx(t), "https://8.8.8.8/start")

	require.NoError(t, err)
	assert.Equal(t, want, page)
}

// EN: The text and the Truncated flag come from the fetcher unchanged.
// RU: Текст и признак Truncated берутся от загрузчика без изменений.
func TestLocalExtract_ReturnsTextAndTruncatedFromFetcher(t *testing.T) {
	for _, truncated := range []bool{false, true} {
		name := "complete"
		if truncated {
			name = "truncated"
		}
		t.Run(name, func(t *testing.T) {
			f := &stubFetcher{page: fetch.Page{URL: "https://8.8.8.8/a", FinalURL: "https://8.8.8.8/a", Text: "Hello, world", Truncated: truncated, Status: fetch.StatusOK}}
			e := backends.NewLocalExtract(f)

			page, err := e.Extract(testCtx(t), "https://8.8.8.8/a")

			require.NoError(t, err)
			assert.Equal(t, "Hello, world", page.Text)
			assert.Equal(t, truncated, page.Truncated)
		})
	}
}

// EN: A fetch error is returned and no page text is produced.
// RU: Ошибка загрузки возвращается, текст страницы не формируется.
func TestLocalExtract_FetchErrorPropagates(t *testing.T) {
	f := &stubFetcher{err: fetch.ErrHTTPStatus}
	e := backends.NewLocalExtract(f)

	page, err := e.Extract(testCtx(t), "https://8.8.8.8/missing")

	require.Error(t, err)
	assert.ErrorIs(t, err, fetch.ErrHTTPStatus)
	assert.NotErrorIs(t, err, backends.ErrNotImplemented)
	assert.Empty(t, page.Text)
}

// EN: With the real fetcher and an extractor policy that allows the test server, HTML becomes text with title, final URL and flags.
// RU: С настоящим загрузчиком и политикой извлекателя, разрешающей тестовый сервер, HTML превращается в текст с заголовком, итоговым URL и признаками.
func TestLocalExtract_RealFetcherExtractsHTML(t *testing.T) {
	mux := http.NewServeMux()
	mux.HandleFunc("/start", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, "/final", http.StatusFound)
	})
	mux.HandleFunc("/final", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write([]byte("<html><head><title>Guide</title></head><body><h1>Install</h1><p>Run the installer twice.</p></body></html>"))
	})
	srv := newServer(t, mux)
	policy := testutil.AllowServers(srv)
	fetcher := fetch.New(rconfig.FetchSettings{MaxBytes: 1 << 20, TimeoutSeconds: 5, MaxRedirects: 3}, fetch.WithPolicy(policy))
	e := backends.NewLocalExtract(fetcher, backends.WithPolicy(policy))

	page, err := e.Extract(testCtx(t), srv.URL+"/start")

	require.NoError(t, err)
	assert.Equal(t, "Guide", page.Title)
	assert.Contains(t, page.Text, "Run the installer twice.")
	assert.Equal(t, srv.URL+"/final", page.FinalURL)
	assert.Equal(t, fetch.StatusOK, page.Status)
	assert.False(t, page.Truncated)
}

// EN: Without a custom policy the default is public-only: a loopback final URL is refused even when the fetcher allowed it.
// RU: Без своей политики действует только-публичная: loopback-итоговый URL отклоняется, даже если загрузчик его разрешил.
func TestLocalExtract_DefaultPolicyIsPublicOnly(t *testing.T) {
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		_, _ = w.Write([]byte("loopback body"))
	}))
	fetcher := fetch.New(rconfig.FetchSettings{MaxBytes: 1 << 20, TimeoutSeconds: 5, MaxRedirects: 3}, fetch.WithPolicy(testutil.AllowServers(srv)))
	e := backends.NewLocalExtract(fetcher)

	page, err := e.Extract(testCtx(t), srv.URL+"/")

	require.Error(t, err)
	assert.True(t, errors.Is(err, fetch.ErrPrivateAddress), "got %v", err)
	assert.False(t, strings.Contains(page.Text, "loopback body"))
}
