package tools_test

import (
	"errors"
	"regexp"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/mcp"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

var sha256Hex = regexp.MustCompile(`^[0-9a-f]{64}$`)

func TestService_EveryCallWritesOneAuditEvent(t *testing.T) {
	srv := articleServer(t)
	failing := fakeFor("a").Do(testutil.Fail(errors.New("down")))
	h := newHarness(t, harnessOptions{
		providers: asProviders(failing, testutil.NewFake("b", provider.ClassWeb)),
		policy:    testutil.AllowServers(srv),
	})
	ctx := bgCtx(t)

	_, err := h.svc.Search(ctx, provider.ClassWeb, toolsSearchInput("first secret question"))
	require.NoError(t, err)
	_, err = h.svc.Search(ctx, provider.ClassWeb, toolsSearchInput("second secret question"))
	require.NoError(t, err)
	_, err = h.svc.Search(ctx, provider.ClassPaper, toolsSearchInput("first secret question"))
	require.Error(t, err, "no provider serves the paper class")
	_, err = h.svc.Fetch(ctx, toolsFetchInput(srv.URL+"/private-looking-path", ""))
	require.NoError(t, err)
	_, err = h.svc.Fetch(ctx, toolsFetchInput("file:///etc/passwd", ""))
	require.Error(t, err)

	records := testutil.ReadAudit(t, h.auditDir)
	require.Len(t, records, 5)
	wantTools := []string{"research_web_search", "research_web_search", "research_paper_search", "research_fetch", "research_fetch"}
	wantStatus := []string{"ok", "ok", "error", "ok", "error"}
	for i, rec := range records {
		assert.Equal(t, wantTools[i], rec.Tool, "record %d", i)
		assert.Equal(t, wantStatus[i], rec.Status, "record %d", i)
		assert.Regexp(t, sha256Hex, rec.ArgsHash, "record %d", i)
		assert.NotEmpty(t, rec.TS)
	}
	assert.NotEqual(t, records[0].ArgsHash, records[1].ArgsHash, "different arguments give different hashes")
	assert.NotEqual(t, records[0].ArgsHash, records[2].ArgsHash, "the class is part of what is hashed")
	text := testutil.ReadAuditText(t, h.auditDir)
	for _, content := range []string{"secret question", srv.URL, "private-looking-path", "/etc/passwd", "result-1"} {
		assert.NotContains(t, text, content, "the audit log holds no query text, URL or result content")
	}
}

func TestService_SameInputGivesSameArgsHash(t *testing.T) {
	h := newHarness(t, harnessOptions{providers: asProviders(fakeFor("a"))})
	ctx := bgCtx(t)

	for range 2 {
		_, err := h.svc.Search(ctx, provider.ClassWeb, toolsSearchInput("repeatable"))
		require.NoError(t, err)
	}

	records := testutil.ReadAudit(t, h.auditDir)
	require.Len(t, records, 2)
	assert.Equal(t, records[0].ArgsHash, records[1].ArgsHash)
}

func TestTool_HandlerCallWritesAuditEventUnderToolName(t *testing.T) {
	h := newHarness(t, harnessOptions{providers: asProviders(fakeFor("a"))})
	tool := h.tool(t, "research_docs_search")

	_, err := tool.Handler(bgCtx(t), []byte(`{"query":"routing","library":"gin"}`))

	require.NoError(t, err)
	records := testutil.ReadAudit(t, h.auditDir)
	require.Len(t, records, 1)
	assert.Equal(t, "research_docs_search", records[0].Tool)
	assert.Equal(t, "ok", records[0].Status)
	assert.Regexp(t, sha256Hex, records[0].ArgsHash)
}

func TestService_AuditWriteFailureIsAnError(t *testing.T) {
	h := newHarness(t, harnessOptions{providers: asProviders(fakeFor("a"))})
	_, err := h.svc.Search(bgCtx(t), provider.ClassWeb, toolsSearchInput("while the audit log works"))
	require.NoError(t, err)
	require.NoError(t, h.audit.Close())

	_, err = h.svc.Search(bgCtx(t), provider.ClassWeb, toolsSearchInput("after the audit log closed"))

	require.Error(t, err, "a call that cannot be audited does not deliver a result")
	var toolErr *mcp.ToolError
	assert.False(t, errors.As(err, &toolErr), "the failure is internal, the client sees the generic text")
}

func TestService_FetchLogFailureIsAnError(t *testing.T) {
	srv := articleServer(t)
	h := newHarness(t, harnessOptions{policy: testutil.AllowServers(srv)})
	_, err := h.svc.Fetch(bgCtx(t), toolsFetchInput(srv.URL+"/one", "s"))
	require.NoError(t, err)
	require.NoError(t, h.store.Close())

	_, err = h.svc.Fetch(bgCtx(t), toolsFetchInput(srv.URL+"/two", "s"))

	require.Error(t, err, "a fetch that cannot be recorded is not delivered")
	var toolErr *mcp.ToolError
	assert.False(t, errors.As(err, &toolErr), "the failure is internal, the client sees the generic text")
	records := testutil.ReadAudit(t, h.auditDir)
	require.Len(t, records, 2)
	assert.Equal(t, "error", records[1].Status)
}
