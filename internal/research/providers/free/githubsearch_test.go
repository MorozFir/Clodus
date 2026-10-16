package free_test

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/providers/free"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

type ghReply struct {
	status int
	header map[string]string
	body   []byte
}

// EN: ghServer answers each request through fn, which gets the path and the 1-based call number for that path.
// RU: ghServer отвечает на каждый запрос через fn, получающую путь и номер вызова этого пути, начиная с 1.
func ghServer(t *testing.T, fn func(path string, n int) ghReply) (string, *reqLog) {
	t.Helper()
	var mu sync.Mutex
	counts := map[string]int{}
	srv, log := newHTTPServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		counts[r.URL.Path]++
		n := counts[r.URL.Path]
		mu.Unlock()
		rep := fn(r.URL.Path, n)
		w.Header().Set("Content-Type", "application/json")
		for k, v := range rep.header {
			w.Header().Set(k, v)
		}
		w.WriteHeader(rep.status)
		_, _ = w.Write(rep.body)
	}))
	return srv.URL, log
}

func recordedGitHub(t *testing.T) func(path string, n int) ghReply {
	repos, code := readFixture(t, "github-repositories.json"), readFixture(t, "github-code.json")
	return func(path string, _ int) ghReply {
		if path == "/search/code" {
			return ghReply{status: http.StatusOK, body: code}
		}
		return ghReply{status: http.StatusOK, body: repos}
	}
}

func noToken() *testutil.Resolver { return &testutil.Resolver{} }

func withToken() *testutil.Resolver {
	return &testutil.Resolver{Values: map[string]string{"github-token": githubToken}}
}

type sleepRecorder struct {
	mu sync.Mutex
	ds []time.Duration
}

func (s *sleepRecorder) sleep(_ context.Context, d time.Duration) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.ds = append(s.ds, d)
	return nil
}

func (s *sleepRecorder) durations() []time.Duration {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]time.Duration(nil), s.ds...)
}

func codeQuery(limit int) provider.Query {
	return provider.Query{Class: provider.ClassCode, Text: "heap", Limit: limit}
}

// EN: Without a token a recorded repository search gives one item per repository.
// RU: Без токена записанный поиск репозиториев дает по элементу на репозиторий.
func TestGitHub_RepositoriesRecorded(t *testing.T) {
	base, log := ghServer(t, recordedGitHub(t))
	g := free.NewGitHubSearch(noToken(), free.WithBaseURL(base))

	resp, err := g.Search(context.Background(), codeQuery(3))

	require.NoError(t, err)
	require.Len(t, resp.Items, 3)
	assert.Equal(t, "https://github.com/arthurkushman/go-hungarian", resp.Items[0].URL)
	assert.Contains(t, resp.Items[0].Title, "arthurkushman/go-hungarian")
	assert.Contains(t, resp.Items[0].Snippet, "Hungarian algorithm")
	assert.Equal(t, "https://github.com/aalpar/deheap", resp.Items[1].URL)
	for _, it := range resp.Items {
		assert.Equal(t, "github-search", it.Provider)
	}
	reqs := log.byPath("/search/repositories")
	require.Len(t, reqs, 1)
	assert.Equal(t, http.MethodGet, reqs[0].Method)
	assert.Contains(t, reqs[0].Query.Get("q"), "heap")
	assert.Equal(t, "3", reqs[0].Query.Get("per_page"))
}

// EN: With a token the recorded code search adds one item per code hit with the file page URL and path.
// RU: С токеном записанный поиск кода добавляет по элементу на найденный файл с URL страницы файла и путем.
func TestGitHub_CodeSearchRecorded(t *testing.T) {
	base, log := ghServer(t, recordedGitHub(t))
	g := free.NewGitHubSearch(withToken(), free.WithBaseURL(base))

	resp, err := g.Search(context.Background(), codeQuery(10))

	require.NoError(t, err)
	urls := map[string]string{}
	for _, it := range resp.Items {
		urls[it.URL] = it.Title
	}
	assert.Len(t, resp.Items, 6)
	codeURL := "https://github.com/golang/go/blob/966c78ed74f45dc3a3ffcb5c4a983de0271a17ce/src/sync/oncefunc.go"
	require.Contains(t, urls, codeURL)
	assert.Contains(t, urls[codeURL], "src/sync/oncefunc.go")
	assert.Contains(t, urls, "https://github.com/arthurkushman/go-hungarian")
	codeReqs := log.byPath("/search/code")
	require.Len(t, codeReqs, 1)
	assert.Contains(t, codeReqs[0].Query.Get("q"), "heap")
}

// EN: A positive Limit caps the merged items of repository and code search.
// RU: Положительный Limit ограничивает объединенные элементы поиска репозиториев и кода.
func TestGitHub_LimitCapsMergedItems(t *testing.T) {
	base, _ := ghServer(t, recordedGitHub(t))
	g := free.NewGitHubSearch(withToken(), free.WithBaseURL(base))

	resp, err := g.Search(context.Background(), codeQuery(4))

	require.NoError(t, err)
	assert.Len(t, resp.Items, 4)
}

// EN: A resolved token is sent as Authorization on every request and enables code search.
// RU: Полученный токен отправляется в Authorization в каждом запросе и включает поиск кода.
func TestGitHub_TokenSendsAuthorizationAndEnablesCodeSearch(t *testing.T) {
	base, log := ghServer(t, recordedGitHub(t))
	g := free.NewGitHubSearch(withToken(), free.WithBaseURL(base))

	_, err := g.Search(context.Background(), codeQuery(10))

	require.NoError(t, err)
	assert.Len(t, log.byPath("/search/code"), 1)
	reqs := log.all()
	require.Len(t, reqs, 2)
	for _, r := range reqs {
		assert.Contains(t, r.Header.Get("Authorization"), githubToken, r.Path)
	}
}

// EN: Without a token only repository search runs, no Authorization header is sent and no error is returned.
// RU: Без токена выполняется только поиск репозиториев, заголовок Authorization не отправляется, ошибки нет.
func TestGitHub_NoTokenRepositoriesOnlyNoHeader(t *testing.T) {
	base, log := ghServer(t, recordedGitHub(t))
	g := free.NewGitHubSearch(noToken(), free.WithBaseURL(base))

	resp, err := g.Search(context.Background(), codeQuery(10))

	require.NoError(t, err)
	assert.Len(t, resp.Items, 3)
	reqs := log.all()
	require.Len(t, reqs, 1)
	assert.Equal(t, "/search/repositories", reqs[0].Path)
	assert.Empty(t, reqs[0].Header.Get("Authorization"))
}

// EN: A 503 answer is retried once after a wait, and the second answer is used.
// RU: Ответ 503 повторяется один раз после ожидания, используется второй ответ.
func TestGitHub_503RetriedOnce(t *testing.T) {
	recorded := recordedGitHub(t)
	base, log := ghServer(t, func(path string, n int) ghReply {
		if n == 1 {
			return ghReply{status: http.StatusServiceUnavailable, body: []byte(`{"message":"unavailable"}`)}
		}
		return recorded(path, n)
	})
	sleeps := &sleepRecorder{}
	g := free.NewGitHubSearch(noToken(), free.WithBaseURL(base), free.WithSleep(sleeps.sleep))

	resp, err := g.Search(context.Background(), codeQuery(3))

	require.NoError(t, err)
	assert.Len(t, resp.Items, 3)
	assert.Len(t, log.byPath("/search/repositories"), 2)
	ds := sleeps.durations()
	require.Len(t, ds, 1)
	assert.Positive(t, ds[0])
}

// EN: Two 503 answers in a row end in an error after exactly two attempts.
// RU: Два ответа 503 подряд завершаются ошибкой ровно после двух попыток.
func TestGitHub_503TwiceIsError(t *testing.T) {
	base, log := ghServer(t, func(string, int) ghReply {
		return ghReply{status: http.StatusServiceUnavailable, body: []byte(`{"message":"unavailable"}`)}
	})
	sleeps := &sleepRecorder{}
	g := free.NewGitHubSearch(noToken(), free.WithBaseURL(base), free.WithSleep(sleeps.sleep))

	resp, err := g.Search(context.Background(), codeQuery(3))

	require.Error(t, err)
	assert.Empty(t, resp.Items)
	assert.Contains(t, err.Error(), "503")
	assert.Len(t, log.byPath("/search/repositories"), 2)
	assert.Len(t, sleeps.durations(), 1)
}

// EN: The wait before the retry ends when the context is cancelled.
// RU: Ожидание перед повтором прерывается отменой контекста.
func TestGitHub_RetryWaitHonoursCancellation(t *testing.T) {
	base, _ := ghServer(t, func(string, int) ghReply {
		return ghReply{status: http.StatusBadGateway, body: []byte(`{}`)}
	})
	blockingSleep := func(ctx context.Context, _ time.Duration) error {
		<-ctx.Done()
		return ctx.Err()
	}
	g := free.NewGitHubSearch(noToken(), free.WithBaseURL(base), free.WithSleep(blockingSleep))
	ctx, cancel := context.WithCancel(context.Background())
	time.AfterFunc(100*time.Millisecond, cancel)
	start := time.Now()

	_, err := g.Search(ctx, codeQuery(3))

	require.Error(t, err)
	assert.ErrorIs(t, err, context.Canceled)
	assert.Less(t, time.Since(start), 2*time.Second)
}

// EN: A primary or secondary rate limit becomes a RateLimitError with the delay the server asked for and is not retried.
// RU: Первичное или вторичное ограничение частоты становится RateLimitError с запрошенной сервером задержкой и не повторяется.
func TestGitHub_RateLimitedMapsToRateLimitError(t *testing.T) {
	tests := []struct {
		name   string
		status int
		header map[string]string
		want   time.Duration
	}{
		{name: "429 with Retry-After", status: http.StatusTooManyRequests, header: map[string]string{"Retry-After": "7"}, want: 7 * time.Second},
		{name: "403 with exhausted limit", status: http.StatusForbidden, header: map[string]string{"X-RateLimit-Remaining": "0", "Retry-After": "12"}, want: 12 * time.Second},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			base, log := ghServer(t, func(string, int) ghReply {
				return ghReply{status: tt.status, header: tt.header, body: []byte(`{"message":"rate limit"}`)}
			})
			sleeps := &sleepRecorder{}
			g := free.NewGitHubSearch(noToken(), free.WithBaseURL(base), free.WithSleep(sleeps.sleep))

			_, err := g.Search(context.Background(), codeQuery(3))

			require.Error(t, err)
			assert.ErrorIs(t, err, provider.ErrRateLimited)
			var rl *provider.RateLimitError
			require.True(t, errors.As(err, &rl))
			assert.Equal(t, tt.want, rl.RetryAfter)
			assert.Len(t, log.all(), 1, "rate limits are not retried by the adapter")
			assert.Empty(t, sleeps.durations())
		})
	}
}

// EN: A 403 that is not a rate limit is a plain error.
// RU: Ответ 403, не являющийся ограничением частоты, является обычной ошибкой.
func TestGitHub_ForbiddenWithoutLimitIsPlainError(t *testing.T) {
	base, _ := ghServer(t, func(string, int) ghReply {
		return ghReply{status: http.StatusForbidden, header: map[string]string{"X-RateLimit-Remaining": "25"}, body: []byte(`{"message":"forbidden"}`)}
	})
	g := free.NewGitHubSearch(noToken(), free.WithBaseURL(base))

	_, err := g.Search(context.Background(), codeQuery(3))

	require.Error(t, err)
	assert.NotErrorIs(t, err, provider.ErrRateLimited)
	assert.Contains(t, err.Error(), strconv.Itoa(http.StatusForbidden))
}

// EN: A body that is not JSON is an error.
// RU: Тело, не являющееся JSON, дает ошибку.
func TestGitHub_MalformedJSONIsError(t *testing.T) {
	base, _ := ghServer(t, func(string, int) ghReply {
		return ghReply{status: http.StatusOK, body: []byte("<html>not json</html>")}
	})
	g := free.NewGitHubSearch(noToken(), free.WithBaseURL(base))

	resp, err := g.Search(context.Background(), codeQuery(3))

	require.Error(t, err)
	assert.Empty(t, resp.Items)
	assert.Contains(t, err.Error(), "github-search")
}
