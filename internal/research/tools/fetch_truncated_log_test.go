package tools_test

import (
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: The fetch tool records the Truncated flag of the page in the fetch log: true for a page cut by the limit and
// EN: false for a complete page, and the result carries the same flag as the logged entry.
// RU: Инструмент загрузки записывает флаг Truncated страницы в журнал загрузок: true для страницы, обрезанной лимитом, и
// RU: false для полной страницы, а результат несет тот же флаг, что и записанная запись.
func TestFetchTool_LogsTruncatedFlag(t *testing.T) {
	large, err := os.ReadFile("../fetch/testdata/large.html")
	require.NoError(t, err)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/small" {
			w.Header().Set("Content-Type", "text/plain")
			_, _ = w.Write([]byte("a complete short page"))
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, _ = w.Write(large)
	}))
	t.Cleanup(srv.Close)
	limits := rconfig.FetchSettings{MaxBytes: 4096, TimeoutSeconds: 5, MaxRedirects: 5}
	h := newHarness(t, harnessOptions{policy: testutil.AllowServers(srv), fetchLimits: &limits})

	cut, err := h.svc.Fetch(bgCtx(t), tools.FetchInput{URL: srv.URL + "/large", SessionID: "s-cut"})
	require.NoError(t, err)
	whole, err := h.svc.Fetch(bgCtx(t), tools.FetchInput{URL: srv.URL + "/small", SessionID: "s-whole"})
	require.NoError(t, err)

	require.True(t, cut.Truncated, "precondition: the large page is cut by the limit")
	require.False(t, whole.Truncated, "precondition: the small page is complete")
	cutEntries, err := h.log.Entries(bgCtx(t), "s-cut")
	require.NoError(t, err)
	require.Len(t, cutEntries, 1)
	assert.True(t, cutEntries[0].Truncated, "the log keeps the flag of a truncated page")
	assert.Equal(t, cut.Text, cutEntries[0].Text)
	wholeEntries, err := h.log.Entries(bgCtx(t), "s-whole")
	require.NoError(t, err)
	require.Len(t, wholeEntries, 1)
	assert.False(t, wholeEntries[0].Truncated, "the log keeps the flag of a complete page")
}
