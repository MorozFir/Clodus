package backends_test

import (
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/research/provider"
)

var _ provider.Provider = (*backends.SearXNG)(nil)

// EN: A recorded successful response maps to items with URL, title, snippet and the provider id, in response order.
// RU: Записанный успешный ответ преобразуется в элементы с URL, заголовком, сниппетом и id провайдера в порядке ответа.
func TestSearXNG_SuccessMapsURLTitleSnippetProvider(t *testing.T) {
	srv := newServer(t, serveJSON(fixture(t, "search_success.json")))
	p := newProvider(t, srv.URL)

	resp, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "golang context", Limit: 10})

	require.NoError(t, err)
	require.Len(t, resp.Items, 3)
	want := []struct{ url, title, snippet string }{
		{"https://go.dev/blog/context", "Go Concurrency Patterns: Context", "Context carries deadlines, cancellation signals and request-scoped values."},
		{"https://pkg.go.dev/context", "context package - context - Go Packages", "Package context defines the Context type."},
		{"http://example.org/notes?id=7&lang=en", "Notes on contexts", "A short article."},
	}
	for i, w := range want {
		assert.Equal(t, w.url, resp.Items[i].URL, "item %d url", i)
		assert.Equal(t, w.title, resp.Items[i].Title, "item %d title", i)
		assert.Equal(t, w.snippet, resp.Items[i].Snippet, "item %d snippet", i)
		assert.Equal(t, "searxng", resp.Items[i].Provider, "item %d provider", i)
	}
}

// EN: A recorded response without results is an empty response, not an error.
// RU: Записанный ответ без результатов - пустой ответ, а не ошибка.
func TestSearXNG_EmptyResultIsEmptyResponse(t *testing.T) {
	srv := newServer(t, serveJSON(fixture(t, "search_empty.json")))
	p := newProvider(t, srv.URL)

	resp, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "nothing", Limit: 5})

	require.NoError(t, err)
	assert.Empty(t, resp.Items)
}

// EN: HTTP error statuses are errors that carry neither the response body nor a rate limit.
// RU: Статусы ошибок HTTP - ошибки, не содержащие тело ответа и не являющиеся ограничением частоты.
func TestSearXNG_HTTPErrorsAreErrors(t *testing.T) {
	for _, code := range []int{http.StatusInternalServerError, http.StatusServiceUnavailable, http.StatusNotFound} {
		t.Run(fmt.Sprint(code), func(t *testing.T) {
			srv := newServer(t, serveStatus(code, "internal-body-marker"))
			p := newProvider(t, srv.URL)

			resp, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q", Limit: 5})

			require.Error(t, err)
			assert.NotErrorIs(t, err, backends.ErrNotImplemented)
			assert.NotErrorIs(t, err, provider.ErrRateLimited)
			assert.NotContains(t, err.Error(), "internal-body-marker")
			assert.Empty(t, resp.Items)
		})
	}
}

// EN: The request goes to /search with format=json, the escaped query text and the category of the class.
// RU: Запрос идет на /search с format=json, экранированным текстом запроса и категорией класса.
func TestSearXNG_RequestShape(t *testing.T) {
	tests := []struct {
		name     string
		class    provider.Class
		text     string
		category string
	}{
		{"web", provider.ClassWeb, "go & rust+c# \"quoted\"", "general"},
		{"docs", provider.ClassDocs, "http client timeout", "general"},
		{"paper", provider.ClassPaper, "attention is all you need", "science"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			var mu sync.Mutex
			var got *http.Request
			srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				mu.Lock()
				got = r.Clone(r.Context())
				mu.Unlock()
				serveJSON(fixture(t, "search_empty.json"))(w, r)
			}))
			p := newProvider(t, srv.URL)

			_, err := p.Search(testCtx(t), provider.Query{Class: tt.class, Text: tt.text, Limit: 5})

			require.NoError(t, err)
			mu.Lock()
			defer mu.Unlock()
			require.NotNil(t, got)
			assert.Equal(t, http.MethodGet, got.Method)
			assert.Equal(t, "/search", got.URL.Path)
			q := got.URL.Query()
			assert.Equal(t, "json", q.Get("format"))
			assert.Equal(t, tt.text, q.Get("q"))
			assert.Equal(t, tt.category, q.Get("categories"))
		})
	}
}

// EN: Search returns at most Limit items and keeps the first ones.
// RU: Search возвращает не более Limit элементов и сохраняет первые.
func TestSearXNG_LimitCapsItems(t *testing.T) {
	srv := newServer(t, serveJSON(fixture(t, "search_success.json")))
	p := newProvider(t, srv.URL)

	resp, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q", Limit: 2})

	require.NoError(t, err)
	require.Len(t, resp.Items, 2)
	assert.Equal(t, "https://go.dev/blog/context", resp.Items[0].URL)
	assert.Equal(t, "https://pkg.go.dev/context", resp.Items[1].URL)
}

// EN: Results whose URL is missing, empty, relative or not http(s) are dropped; the valid ones keep their order.
// RU: Результаты с отсутствующим, пустым, относительным или не http(s) URL отбрасываются; остальные сохраняют порядок.
func TestSearXNG_DropsResultsWithoutHTTPURL(t *testing.T) {
	srv := newServer(t, serveJSON(fixture(t, "search_mixed_urls.json")))
	p := newProvider(t, srv.URL)

	resp, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q", Limit: 10})

	require.NoError(t, err)
	require.Len(t, resp.Items, 2)
	assert.Equal(t, "https://valid.example/one", resp.Items[0].URL)
	assert.Equal(t, "first valid", resp.Items[0].Snippet)
	assert.Equal(t, "http://valid.example/two", resp.Items[1].URL)
}

// EN: The descriptor names the provider, its classes, a free cost model and no credential.
// RU: Описание называет провайдера, его классы, бесплатную модель стоимости и отсутствие секрета.
func TestSearXNG_Descriptor(t *testing.T) {
	srv := newServer(t, serveJSON(fixture(t, "search_empty.json")))
	p := newProvider(t, srv.URL)

	d := p.Descriptor()

	assert.Equal(t, "searxng", d.ID)
	assert.ElementsMatch(t, []provider.Class{provider.ClassWeb, provider.ClassDocs, provider.ClassPaper}, d.Classes)
	assert.False(t, d.RequiresCredential)
	assert.Empty(t, d.Credential)
	assert.Equal(t, provider.CostFree, d.Cost.Kind)
	assert.Zero(t, d.Cost.PerCallUSD)
}

// EN: A body that is not valid JSON is a bad response.
// RU: Тело, не являющееся корректным JSON, - некорректный ответ.
func TestSearXNG_MalformedJSONIsBadResponse(t *testing.T) {
	for name, body := range map[string]string{
		"truncated":   `{"results": [{"url": "https://a.example/", "title": "a"`,
		"not-json":    "plain text answer",
		"wrong-shape": `{"results": "not-a-list"}`,
	} {
		t.Run(name, func(t *testing.T) {
			srv := newServer(t, serveJSON([]byte(body)))
			p := newProvider(t, srv.URL)

			resp, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q", Limit: 5})

			require.Error(t, err)
			assert.ErrorIs(t, err, backends.ErrBadResponse)
			assert.Empty(t, resp.Items)
		})
	}
}

// EN: A body of unbounded size is cut off: the call fails and the server is not drained to the end.
// RU: Тело неограниченного размера обрывается: вызов завершается ошибкой, сервер не вычитывается до конца.
func TestSearXNG_OversizedBodyIsBounded(t *testing.T) {
	const total = 64 << 20
	chunk := []byte(strings.Repeat(`{"url":"https://a.example/x","title":"t","content":"c"},`, 1200))
	var mu sync.Mutex
	written := 0
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"results":[`))
		for written < total {
			n, err := w.Write(chunk)
			mu.Lock()
			written += n
			mu.Unlock()
			if err != nil {
				return
			}
		}
	}))
	p := newProvider(t, srv.URL)

	_, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q", Limit: 5})

	require.Error(t, err)
	assert.NotErrorIs(t, err, backends.ErrNotImplemented)
	time.Sleep(100 * time.Millisecond)
	mu.Lock()
	defer mu.Unlock()
	assert.Less(t, written, total, "server must not be drained to the end")
}

// EN: HTTP 429 is a rate limit error carrying the Retry-After delay when the header is present.
// RU: HTTP 429 - ошибка ограничения частоты с задержкой из Retry-After, когда заголовок присутствует.
func TestSearXNG_429ReturnsRateLimitErrorWithRetryAfter(t *testing.T) {
	tests := []struct {
		name   string
		header string
		want   time.Duration
	}{
		{"seconds", "7", 7 * time.Second},
		{"absent", "", 0},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				if tt.header != "" {
					w.Header().Set("Retry-After", tt.header)
				}
				w.WriteHeader(http.StatusTooManyRequests)
			}))
			p := newProvider(t, srv.URL)

			_, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q", Limit: 5})

			require.Error(t, err)
			assert.ErrorIs(t, err, provider.ErrRateLimited)
			var limited *provider.RateLimitError
			require.True(t, errors.As(err, &limited), "error must be a *provider.RateLimitError")
			assert.Equal(t, tt.want, limited.RetryAfter)
		})
	}
}

// EN: Query text with reserved characters reaches the server unchanged (one value, no extra parameters).
// RU: Текст запроса с зарезервированными символами доходит до сервера без изменений (одно значение, без лишних параметров).
func TestSearXNG_QueryCannotInjectParameters(t *testing.T) {
	var mu sync.Mutex
	var raw url.Values
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		raw = r.URL.Query()
		mu.Unlock()
		serveJSON(fixture(t, "search_empty.json"))(w, r)
	}))
	p := newProvider(t, srv.URL)
	text := "x&format=html&categories=files#frag"

	_, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: text, Limit: 5})

	require.NoError(t, err)
	mu.Lock()
	defer mu.Unlock()
	assert.Equal(t, text, raw.Get("q"))
	assert.Equal(t, []string{"json"}, raw["format"])
	assert.Equal(t, []string{"general"}, raw["categories"])
}
