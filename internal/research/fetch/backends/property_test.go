package backends_test

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"net/http"
	"net/netip"
	"strings"
	"sync"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/research/provider"
)

const propertyRuns = 40

type genResult struct {
	URL     string `json:"url"`
	Title   string `json:"title"`
	Content string `json:"content"`
}

// EN: genResults builds a random result list in which every result has a unique title and about one third have an unusable URL.
// RU: genResults строит случайный список результатов, где у каждого уникальный заголовок и примерно у трети непригодный URL.
func genResults(rng *rand.Rand) []genResult {
	bad := []string{"", "javascript:alert(1)", "ftp://files.example/a", "/relative", "mailto:a@b.example", "data:text/html,x"}
	n := rng.Intn(15)
	out := make([]genResult, n)
	for i := range out {
		u := fmt.Sprintf("https://site%d.example/p/%d", i, rng.Intn(1000))
		if rng.Intn(2) == 0 {
			u = strings.Replace(u, "https", "http", 1)
		}
		if rng.Intn(3) == 0 {
			u = bad[rng.Intn(len(bad))]
		}
		out[i] = genResult{URL: u, Title: fmt.Sprintf("title-%d", i), Content: fmt.Sprintf("content-%d", i)}
	}
	return out
}

func usableURL(u string) bool {
	return strings.HasPrefix(u, "http://") || strings.HasPrefix(u, "https://")
}

// EN: dynamicServer serves the body that the test sets last.
// RU: dynamicServer отдает тело, которое тест задал последним.
type dynamicServer struct {
	mu   sync.Mutex
	body []byte
}

func (d *dynamicServer) set(body []byte) {
	d.mu.Lock()
	d.body = body
	d.mu.Unlock()
}

func (d *dynamicServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	d.mu.Lock()
	body := d.body
	d.mu.Unlock()
	serveJSON(body)(w, r)
}

// EN: For any SearXNG response and any Limit L >= 1, Search returns at most L items, each with an http(s) URL and provider searxng.
// RU: Для любого ответа SearXNG и любого Limit L >= 1 Search возвращает не более L элементов, каждый с URL http(s) и провайдером searxng.
func TestSearXNG_PropertyAtMostLimitHTTPURLsAndProvider(t *testing.T) {
	rng := rand.New(rand.NewSource(20261016))
	dyn := &dynamicServer{}
	srv := newServer(t, dyn)
	p := newProvider(t, srv.URL)
	for run := 0; run < propertyRuns; run++ {
		results := genResults(rng)
		body, err := json.Marshal(map[string]any{"results": results})
		require.NoError(t, err)
		dyn.set(body)
		limit := 1 + rng.Intn(10)

		resp, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q", Limit: limit})

		require.NoError(t, err, "run %d", run)
		assert.LessOrEqual(t, len(resp.Items), limit, "run %d", run)
		for _, item := range resp.Items {
			assert.True(t, usableURL(item.URL), "run %d url %q", run, item.URL)
			assert.Equal(t, "searxng", item.Provider, "run %d", run)
		}
	}
}

// EN: For any result list, Search keeps the order of the backend response: the items are the first usable results, in order.
// RU: Для любого списка результатов Search сохраняет порядок ответа бэкенда: элементы - первые пригодные результаты по порядку.
func TestSearXNG_PropertyKeepsBackendOrder(t *testing.T) {
	rng := rand.New(rand.NewSource(20261017))
	dyn := &dynamicServer{}
	srv := newServer(t, dyn)
	p := newProvider(t, srv.URL)
	for run := 0; run < propertyRuns; run++ {
		results := genResults(rng)
		body, err := json.Marshal(map[string]any{"results": results})
		require.NoError(t, err)
		dyn.set(body)
		limit := 1 + rng.Intn(20)
		var want []string
		for _, r := range results {
			if usableURL(r.URL) && len(want) < limit {
				want = append(want, r.Title)
			}
		}

		resp, err := p.Search(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q", Limit: limit})

		require.NoError(t, err, "run %d", run)
		got := make([]string, len(resp.Items))
		for i, item := range resp.Items {
			got[i] = item.Title
		}
		assert.Equal(t, append([]string{}, want...), append([]string{}, got...), "run %d", run)
	}
}

// EN: For any call, DefaultOrder equals the decision report table and mutating a returned map does not change the next result.
// RU: Для любого вызова DefaultOrder равен таблице отчета о решении, а изменение возвращенной карты не меняет следующий результат.
func TestDefaultOrder_PropertyEqualsReportAndIsolatedFromMutation(t *testing.T) {
	rng := rand.New(rand.NewSource(20261018))
	for run := 0; run < propertyRuns; run++ {
		got := backends.DefaultOrder()
		require.NotNil(t, got, "run %d", run)
		require.Equal(t, decisionReportOrder(), got, "run %d", run)
		for key, list := range got {
			switch rng.Intn(4) {
			case 0:
				got[key] = append(list, "mutated")
			case 1:
				if len(list) > 0 {
					list[rng.Intn(len(list))] = "mutated"
				}
			case 2:
				delete(got, key)
			default:
				got[key+"-x"] = []string{"mutated"}
			}
		}
	}
}

// EN: randomNonPublic returns a random address that is loopback, private, link-local or unspecified.
// RU: randomNonPublic возвращает случайный адрес loopback, частный, link-local или неопределенный.
func randomNonPublic(rng *rand.Rand) string {
	b := func() int { return rng.Intn(256) }
	switch rng.Intn(7) {
	case 0:
		return fmt.Sprintf("127.%d.%d.%d", b(), b(), b())
	case 1:
		return fmt.Sprintf("10.%d.%d.%d", b(), b(), b())
	case 2:
		return fmt.Sprintf("172.%d.%d.%d", 16+rng.Intn(16), b(), b())
	case 3:
		return fmt.Sprintf("192.168.%d.%d", b(), b())
	case 4:
		return fmt.Sprintf("169.254.%d.%d", b(), b())
	case 5:
		return "[::1]"
	default:
		return fmt.Sprintf("[fe80::%x]", 1+rng.Intn(0xffff))
	}
}

// EN: For any page whose FinalURL host is not a public address, Extract fails with fetch.ErrPrivateAddress and returns no text.
// RU: Для любой страницы, у которой хост FinalURL не публичный адрес, Extract завершается fetch.ErrPrivateAddress и не возвращает текст.
func TestLocalExtract_PropertyNonPublicFinalURLIsRefused(t *testing.T) {
	rng := rand.New(rand.NewSource(20261019))
	for run := 0; run < propertyRuns*2; run++ {
		host := randomNonPublic(rng)
		scheme := []string{"http", "https"}[rng.Intn(2)]
		final := fmt.Sprintf("%s://%s:%d/p%d", scheme, host, 1+rng.Intn(65535), rng.Intn(100))
		addr, err := netip.ParseAddr(strings.Trim(host, "[]"))
		require.NoError(t, err)
		require.False(t, fetch.PublicOnly{}.Allow(netip.AddrPortFrom(addr, 80)), "generator produced a public address %s", host)
		f := &stubFetcher{page: fetch.Page{URL: "https://8.8.8.8/start", FinalURL: final, Text: "secret", Status: fetch.StatusOK}}
		e := backends.NewLocalExtract(f)

		page, err := e.Extract(testCtx(t), "https://8.8.8.8/start")

		require.Error(t, err, "final %s", final)
		assert.ErrorIs(t, err, fetch.ErrPrivateAddress, "final %s", final)
		assert.Empty(t, page.Text, "final %s", final)
	}
}
