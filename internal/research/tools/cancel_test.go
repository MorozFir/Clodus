package tools_test

import (
	"context"
	"io"
	"net/http"
	"sync"
	"testing"
	"time"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/mcp"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: observingBlocker blocks until its context ends and reports that it saw the cancellation.
// RU: observingBlocker блокируется до завершения своего контекста и сообщает, что увидел отмену.
func observingBlocker(id string) (*testutil.Fake, <-chan struct{}) {
	seen := make(chan struct{})
	var once sync.Once
	fake := testutil.NewFake(id, provider.ClassWeb).Do(func(ctx context.Context, _ provider.Query) (provider.Response, error) {
		<-ctx.Done()
		once.Do(func() { close(seen) })
		return provider.Response{}, ctx.Err()
	})
	return fake, seen
}

func waitFor(t *testing.T, ch <-chan struct{}, what string) {
	t.Helper()
	select {
	case <-ch:
	case <-time.After(5 * time.Second):
		t.Fatalf("timed out waiting for %s", what)
	}
}

func TestSearch_CancelledCallStillWritesAuditEntry(t *testing.T) {
	blocker, seen := observingBlocker("slow")
	h := newHarness(t, harnessOptions{providers: asProviders(blocker), serviceOpts: []tools.Option{tools.WithPersistTimeout(time.Second)}})
	ctx, cancel := context.WithCancel(bgCtx(t))
	result := make(chan error, 1)
	var delivered bool
	go func() {
		out, err := h.svc.Search(ctx, provider.ClassWeb, toolsSearchInput("slow query"))
		delivered = out.ServedBy != "" || len(out.Items) > 0
		result <- err
	}()
	waitFor(t, blocker.Entered(), "the provider attempt to start")

	cancel()

	waitFor(t, seen, "the provider attempt to observe the cancellation")
	select {
	case err := <-result:
		require.ErrorIs(t, err, context.Canceled)
		assert.False(t, delivered, "no result is delivered")
	case <-time.After(5 * time.Second):
		t.Fatal("Search did not return after the cancellation")
	}
	records := testutil.ReadAudit(t, h.auditDir)
	require.Len(t, records, 1, "the audit entry is written although the request context ended")
	assert.Equal(t, "research_web_search", records[0].Tool)
	assert.Equal(t, "cancelled", records[0].Status)
}

func TestFetch_CancelledAfterBodyReadStillStoresLogRow(t *testing.T) {
	ctx, cancel := context.WithCancel(bgCtx(t))
	transport := testutil.RoundTripFunc(func(req *http.Request) (*http.Response, error) {
		return testutil.Response(req, "text/plain", testutil.NewEOFHookBody("complete body of the page", cancel)), nil
	})
	h := newHarness(t, harnessOptions{transport: transport})

	out, err := h.svc.Fetch(ctx, toolsFetchInput("https://docs.example.test/page", "cancelled-session"))

	require.ErrorIs(t, err, context.Canceled)
	assert.Empty(t, out.Text, "no result is delivered")
	rows, listErr := h.log.Entries(bgCtx(t), "cancelled-session")
	require.NoError(t, listErr)
	require.Len(t, rows, 1, "the body was read completely, so the fetch is recorded")
	assert.Equal(t, "complete body of the page", rows[0].Text)
	assert.Equal(t, "https://docs.example.test/page", rows[0].URL)
	records := testutil.ReadAudit(t, h.auditDir)
	require.Len(t, records, 1)
	assert.Equal(t, "research_fetch", records[0].Tool)
	assert.Equal(t, "cancelled", records[0].Status)
}

func TestFetch_CancelledMidTransferStoresNoRow(t *testing.T) {
	ctx, cancel := context.WithCancel(bgCtx(t))
	transport := testutil.RoundTripFunc(func(req *http.Request) (*http.Response, error) {
		return testutil.Response(req, "text/plain", testutil.NewStallingBody(req.Context(), cancel)), nil
	})
	h := newHarness(t, harnessOptions{transport: transport})

	out, err := h.svc.Fetch(ctx, toolsFetchInput("https://docs.example.test/page", "partial-session"))

	require.ErrorIs(t, err, context.Canceled)
	assert.Empty(t, out.Text)
	rows, listErr := h.log.Entries(bgCtx(t), "partial-session")
	require.NoError(t, listErr)
	assert.Empty(t, rows, "an incomplete body is not recorded")
	records := testutil.ReadAudit(t, h.auditDir)
	require.Len(t, records, 1)
	assert.Equal(t, "cancelled", records[0].Status)
}

// EN: nopWriteCloser leaves the underlying writer open when the transport closes.
// RU: nopWriteCloser оставляет нижележащий writer открытым при закрытии транспорта.
type nopWriteCloser struct{ io.Writer }

func (nopWriteCloser) Close() error { return nil }

func TestTools_StdinCloseCancelsInFlightCall(t *testing.T) {
	blocker, seen := observingBlocker("slow")
	h := newHarness(t, harnessOptions{providers: asProviders(blocker)})
	srv := mcp.NewServer(h.tools, mcp.Options{Logger: discardLogger()})
	stdinReader, stdinWriter := io.Pipe()
	var stdout logSink
	transport := &sdk.IOTransport{Reader: stdinReader, Writer: nopWriteCloser{&stdout}}
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	served := make(chan error, 1)
	go func() { served <- mcp.Serve(ctx, srv, transport) }()
	send := func(line string) {
		t.Helper()
		_, err := io.WriteString(stdinWriter, line+"\n")
		require.NoError(t, err)
	}
	send(`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"stdin-test","version":"0"}}}`)
	send(`{"jsonrpc":"2.0","method":"notifications/initialized"}`)
	send(`{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"research_web_search","arguments":{"query":"slow"}}}`)
	waitFor(t, blocker.Entered(), "the provider attempt to start")

	// EN: Closing the write end of the pipe is what a client does when it closes stdin of the server.
	// RU: Закрытие записывающего конца канала - это то, что делает клиент, закрывая stdin сервера.
	require.NoError(t, stdinWriter.Close())

	// EN: The attempt timeout is 5 s; the cancellation must arrive far earlier.
	// RU: Таймаут попытки - 5 с; отмена должна прийти намного раньше.
	select {
	case <-seen:
	case <-time.After(2 * time.Second):
		t.Fatal("the provider attempt was not cancelled when stdin closed")
	}
	select {
	case serveErr := <-served:
		assert.NoError(t, serveErr)
	case <-time.After(8 * time.Second):
		t.Fatal("Serve did not return after stdin closed")
	}
	require.Eventually(t, func() bool {
		records := testutil.TryReadAudit(h.auditDir)
		return len(records) == 1 && records[0].Status == "cancelled"
	}, 5*time.Second, 20*time.Millisecond, "the cancelled call is audited")
	assert.Equal(t, "research_web_search", testutil.TryReadAudit(h.auditDir)[0].Tool)
	assert.NotContains(t, stdout.String(), `"id":2`, "no result is delivered for the cancelled call")
}
