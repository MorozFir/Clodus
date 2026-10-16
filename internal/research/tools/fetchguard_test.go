package tools_test

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/mcp"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: reasonedError is a guard error that names its own failure reason.
// RU: reasonedError - ошибка охранника, которая сама называет причину сбоя.
type reasonedError struct{ reason string }

func (e reasonedError) Error() string         { return "guard error text" }
func (e reasonedError) FailureReason() string { return e.reason }

// EN: guardDouble is a fetch guard that records the checked URLs and returns a fixed error.
// RU: guardDouble - охранник загрузки, записывающий проверенные URL и возвращающий заданную ошибку.
type guardDouble struct {
	mu   sync.Mutex
	urls []string
	err  error
}

func (g *guardDouble) CheckFetch(_ context.Context, rawURL string) error {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.urls = append(g.urls, rawURL)
	return g.err
}

func (g *guardDouble) checked() []string {
	g.mu.Lock()
	defer g.mu.Unlock()
	return append([]string(nil), g.urls...)
}

// EN: countingServer serves an article and counts the requests it receives.
// RU: countingServer отдает статью и считает полученные запросы.
func countingServer(t *testing.T) (*httptest.Server, *atomic.Int64) {
	t.Helper()
	var hits atomic.Int64
	inner := articleServer(t)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		inner.Config.Handler.ServeHTTP(w, r)
	}))
	t.Cleanup(srv.Close)
	return srv, &hits
}

func guardedHarness(t *testing.T, srv *httptest.Server, g tools.FetchGuard) *harness {
	t.Helper()
	opts := harnessOptions{providers: asProviders(fakeFor("a")), policy: testutil.AllowServers(srv)}
	if g != nil {
		opts.serviceOpts = []tools.Option{tools.WithFetchGuard(g)}
	}
	return newHarness(t, opts)
}

func TestFetch_GuardRejectionIsToolErrorWithoutRequest(t *testing.T) {
	srv, hits := countingServer(t)
	g := &guardDouble{err: reasonedError{reason: "secret-detected:rule-x"}}
	h := guardedHarness(t, srv, g)
	target := srv.URL + "/page?token=value"

	_, err := h.svc.Fetch(bgCtx(t), toolsFetchInput(target, "s1"))

	var toolErr *mcp.ToolError
	require.ErrorAs(t, err, &toolErr, "a rejection reaches the client as a tool error")
	assert.Equal(t, "fetch rejected: secret-detected:rule-x", toolErr.Text)
	assert.Equal(t, []string{target}, g.checked(), "the guard checks the URL given by the caller")
	assert.Equal(t, int64(0), hits.Load(), "no fetch request is made")
	rows, listErr := h.log.Entries(bgCtx(t), "s1")
	require.NoError(t, listErr)
	assert.Empty(t, rows, "no fetch log row is written")
}

func TestFetch_GuardPassesThrough(t *testing.T) {
	srv, hits := countingServer(t)
	g := &guardDouble{}
	h := guardedHarness(t, srv, g)

	out, err := h.svc.Fetch(bgCtx(t), toolsFetchInput(srv.URL+"/article", "s2"))

	require.NoError(t, err)
	assert.Equal(t, []string{srv.URL + "/article"}, g.checked(), "the guard ran once, with the URL, before the fetch")
	assert.Equal(t, int64(1), hits.Load())
	assert.NotEmpty(t, out.Text)
	rows, listErr := h.log.Entries(bgCtx(t), "s2")
	require.NoError(t, listErr)
	assert.Len(t, rows, 1, "an accepted fetch is logged as before")
}

func TestFetch_GuardErrorWithoutReasonIsInternal(t *testing.T) {
	srv, hits := countingServer(t)
	errPlain := errors.New("guard failure without a reason")
	h := guardedHarness(t, srv, &guardDouble{err: errPlain})

	_, err := h.svc.Fetch(bgCtx(t), toolsFetchInput(srv.URL+"/article", "s3"))

	require.ErrorIs(t, err, errPlain, "the guard error is wrapped")
	var toolErr *mcp.ToolError
	assert.NotErrorAs(t, err, &toolErr, "an error without a reason stays internal and is masked by the server")
	assert.Equal(t, int64(0), hits.Load())
}

func TestFetch_NoGuardUnchanged(t *testing.T) {
	srv, hits := countingServer(t)
	plain := guardedHarness(t, srv, nil)

	out, err := plain.svc.Fetch(bgCtx(t), toolsFetchInput(srv.URL+"/article", "s4"))

	require.NoError(t, err, "without a guard the fetch behaves as before")
	assert.NotEmpty(t, out.Text)
	assert.Equal(t, int64(1), hits.Load())

	g := &guardDouble{}
	guarded := guardedHarness(t, srv, g)
	_, err = guarded.svc.Fetch(bgCtx(t), toolsFetchInput(srv.URL+"/article", "s5"))
	require.NoError(t, err)
	assert.Len(t, g.checked(), 1, "the same fetch with a guard is checked once")
	assert.Equal(t, int64(2), hits.Load())
}

func TestFetch_RejectedFetchStillAudited(t *testing.T) {
	srv, _ := countingServer(t)
	h := guardedHarness(t, srv, &guardDouble{err: reasonedError{reason: "local-only"}})
	target := srv.URL + "/private-looking-path?q=value"

	_, err := h.svc.Fetch(bgCtx(t), toolsFetchInput(target, ""))

	require.Error(t, err)
	records := testutil.ReadAudit(t, h.auditDir)
	require.Len(t, records, 1, "one audit event for the rejected call")
	assert.Equal(t, "research_fetch", records[0].Tool)
	assert.Equal(t, "error", records[0].Status)
	assert.Regexp(t, sha256Hex, records[0].ArgsHash)
	assert.NotContains(t, testutil.ReadAuditText(t, h.auditDir), "private-looking-path", "the audit log holds no URL")
}
