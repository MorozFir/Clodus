package free_test

import (
	"context"
	"net/http"
	"strconv"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/providers/free"
)

const emptyFeed = `<?xml version='1.0' encoding='UTF-8'?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>arXiv Query</title></feed>`

func arxivServer(t *testing.T, status int, ctype string, body []byte) (*free.Arxiv, *reqLog) {
	t.Helper()
	srv, log := newHTTPServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", ctype)
		w.WriteHeader(status)
		_, _ = w.Write(body)
	}))
	return free.NewArxiv(free.WithBaseURL(srv.URL)), log
}

// EN: A recorded Atom feed gives one item per entry with the abstract page URL, title and abstract text.
// RU: Записанная лента Atom дает по одному элементу на запись с URL страницы, заголовком и текстом аннотации.
func TestArxiv_ParsesRecordedFeed(t *testing.T) {
	a, log := arxivServer(t, http.StatusOK, "application/atom+xml", readFixture(t, "arxiv-feed.xml"))

	resp, err := a.Search(context.Background(), provider.Query{Class: provider.ClassPaper, Text: "transformer", Limit: 3})

	require.NoError(t, err)
	require.Len(t, resp.Items, 3)
	assert.Equal(t, "https://arxiv.org/abs/2209.15001v3", resp.Items[0].URL)
	assert.Equal(t, "Dilated Neighborhood Attention Transformer", resp.Items[0].Title)
	assert.Contains(t, resp.Items[0].Snippet, "Transformers are quickly becoming one of the most heavily applied")
	assert.Equal(t, "https://arxiv.org/abs/2605.26355v1", resp.Items[1].URL)
	assert.Equal(t, "https://arxiv.org/abs/2309.01692v1", resp.Items[2].URL)
	for _, it := range resp.Items {
		assert.Equal(t, "arxiv", it.Provider)
	}
	reqs := log.all()
	require.Len(t, reqs, 1)
	assert.Equal(t, http.MethodGet, reqs[0].Method)
	assert.Equal(t, "/api/query", reqs[0].Path)
	assert.Contains(t, reqs[0].Query.Get("search_query"), "transformer")
	assert.Equal(t, "3", reqs[0].Query.Get("max_results"))
}

// EN: The item count never exceeds a positive Query.Limit.
// RU: Число элементов не превышает положительный Query.Limit.
func TestArxiv_LimitTruncatesItems(t *testing.T) {
	a, _ := arxivServer(t, http.StatusOK, "application/atom+xml", readFixture(t, "arxiv-feed.xml"))

	resp, err := a.Search(context.Background(), provider.Query{Class: provider.ClassPaper, Text: "transformer", Limit: 2})

	require.NoError(t, err)
	require.Len(t, resp.Items, 2)
	assert.Equal(t, "https://arxiv.org/abs/2209.15001v3", resp.Items[0].URL)
}

// EN: A feed without entries is an empty response, not an error.
// RU: Лента без записей является пустым ответом, а не ошибкой.
func TestArxiv_EmptyFeedIsEmptyResponse(t *testing.T) {
	a, _ := arxivServer(t, http.StatusOK, "application/atom+xml", []byte(emptyFeed))

	resp, err := a.Search(context.Background(), provider.Query{Class: provider.ClassPaper, Text: "nothing", Limit: 3})

	require.NoError(t, err)
	assert.Empty(t, resp.Items)
}

// EN: A non-success HTTP status is an error that names the provider and the status.
// RU: Неуспешный HTTP-статус является ошибкой, в которой указаны провайдер и статус.
func TestArxiv_HTTPErrorIsError(t *testing.T) {
	for _, status := range []int{http.StatusInternalServerError, http.StatusBadGateway, http.StatusNotFound} {
		t.Run(http.StatusText(status), func(t *testing.T) {
			a, _ := arxivServer(t, status, "text/plain", []byte("upstream failure"))

			resp, err := a.Search(context.Background(), provider.Query{Class: provider.ClassPaper, Text: "transformer", Limit: 3})

			require.Error(t, err)
			assert.Empty(t, resp.Items)
			assert.Contains(t, err.Error(), "arxiv")
			assert.Contains(t, err.Error(), strconv.Itoa(status))
		})
	}
}

// EN: A body that is not well-formed XML is an error and yields no items.
// RU: Тело, не являющееся корректным XML, дает ошибку и ни одного элемента.
func TestArxiv_MalformedXMLIsError(t *testing.T) {
	a, _ := arxivServer(t, http.StatusOK, "application/atom+xml", []byte("<feed><entry><title>broken"))

	resp, err := a.Search(context.Background(), provider.Query{Class: provider.ClassPaper, Text: "transformer", Limit: 3})

	require.Error(t, err)
	assert.Empty(t, resp.Items)
	assert.Contains(t, err.Error(), "arxiv")
}
