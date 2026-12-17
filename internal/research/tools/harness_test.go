package tools_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/jsonschema-go/jsonschema"
	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/mcp"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
	"github.com/MorozFir/clodus/internal/state"
)

var allClasses = []provider.Class{provider.ClassWeb, provider.ClassDocs, provider.ClassCode, provider.ClassPaper}

// EN: toolNames maps each source class to the name of its search tool.
// RU: toolNames сопоставляет каждый класс источников с именем его инструмента поиска.
var toolNames = map[provider.Class]string{
	provider.ClassWeb:   "research_web_search",
	provider.ClassDocs:  "research_docs_search",
	provider.ClassCode:  "research_code_search",
	provider.ClassPaper: "research_paper_search",
}

// EN: harnessOptions select the doubles behind the service under test.
// RU: harnessOptions выбирают двойники, стоящие за тестируемым сервисом.
type harnessOptions struct {
	providers   []provider.Provider
	policy      fetch.Policy
	transport   http.RoundTripper
	fetchLimits *rconfig.FetchSettings
	serviceOpts []tools.Option
}

// EN: harness is a service wired to test providers, a real state database and a real audit log in temporary directories.
// RU: harness - сервис, подключенный к тестовым провайдерам, настоящей базе состояния и настоящему журналу аудита во временных каталогах.
type harness struct {
	svc      *tools.Service
	tools    []mcp.Tool
	log      *fetch.Log
	store    *state.Store
	audit    *audit.Logger
	auditDir string
}

func newHarness(t *testing.T, o harnessOptions) *harness {
	t.Helper()
	reg, settings := testutil.NewRegistry(t, o.providers...)
	if o.fetchLimits != nil {
		settings.Fetch = *o.fetchLimits
	}
	noWait := func(ctx context.Context, _ time.Duration) error { return ctx.Err() }
	r := router.New(reg, settings, router.WithClock(testutil.FixedClock()), router.WithSleep(noWait))
	fetchOpts := []fetch.Option{fetch.WithClock(testutil.FixedClock())}
	if o.policy != nil {
		fetchOpts = append(fetchOpts, fetch.WithPolicy(o.policy))
	}
	if o.transport != nil {
		fetchOpts = append(fetchOpts, fetch.WithTransport(o.transport))
	}
	store := testutil.OpenStore(t)
	log := fetch.NewLog(store.DB())
	auditLog, auditDir := testutil.OpenAudit(t)
	svc := tools.NewService(r, fetch.New(settings.Fetch, fetchOpts...), log, auditLog,
		append([]tools.Option{tools.WithClock(testutil.FixedClock())}, o.serviceOpts...)...)
	return &harness{svc: svc, tools: tools.NewTools(svc), log: log, store: store, audit: auditLog, auditDir: auditDir}
}

func discardLogger() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }

func fakeFor(id string) *testutil.Fake { return testutil.NewFake(id, allClasses...) }

func asProviders(fakes ...*testutil.Fake) []provider.Provider {
	out := make([]provider.Provider, 0, len(fakes))
	for _, f := range fakes {
		out = append(out, f)
	}
	return out
}

// EN: connect serves the tools of the harness over an in-memory transport and returns a connected client session.
// RU: connect публикует инструменты harness через транспорт в памяти и возвращает подключенную клиентскую сессию.
func (h *harness) connect(t *testing.T, opts ...mcp.Options) *sdk.ClientSession {
	t.Helper()
	options := mcp.Options{Logger: discardLogger()}
	if len(opts) > 0 {
		options = opts[0]
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	t.Cleanup(cancel)
	srv := mcp.NewServer(h.tools, options)
	serverSide, clientSide := sdk.NewInMemoryTransports()
	serverSession, err := srv.Connect(ctx, serverSide, nil)
	require.NoError(t, err)
	t.Cleanup(func() { _ = serverSession.Close() })
	client := sdk.NewClient(&sdk.Implementation{Name: "test-client", Version: "0"}, nil)
	session, err := client.Connect(ctx, clientSide, nil)
	require.NoError(t, err)
	t.Cleanup(func() { _ = session.Close() })
	return session
}

func (h *harness) tool(t *testing.T, name string) mcp.Tool {
	t.Helper()
	for _, tool := range h.tools {
		if tool.Name == name {
			return tool
		}
	}
	require.FailNow(t, "tool is not registered", name)
	return mcp.Tool{}
}

func callTool(t *testing.T, session *sdk.ClientSession, name string, args any) *sdk.CallToolResult {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	res, err := session.CallTool(ctx, &sdk.CallToolParams{Name: name, Arguments: args})
	require.NoError(t, err, "a tool failure is a tool result, not a protocol error")
	require.NotNil(t, res)
	return res
}

func resultText(t *testing.T, res *sdk.CallToolResult) string {
	t.Helper()
	var sb strings.Builder
	for _, c := range res.Content {
		text, ok := c.(*sdk.TextContent)
		require.True(t, ok, "results carry text content")
		sb.WriteString(text.Text)
	}
	return sb.String()
}

// EN: structured returns the structured content of a successful result as a JSON object.
// RU: structured возвращает структурированное содержимое успешного результата как JSON-объект.
func structured(t *testing.T, res *sdk.CallToolResult) map[string]any {
	t.Helper()
	require.False(t, res.IsError, "unexpected error result: %s", func() string {
		if len(res.Content) == 0 {
			return ""
		}
		return resultText(t, res)
	}())
	encoded, err := json.Marshal(res.StructuredContent)
	require.NoError(t, err)
	var out map[string]any
	require.NoError(t, json.Unmarshal(encoded, &out))
	require.NotEmpty(t, out, "the result has structured content")
	return out
}

// EN: validateAgainst checks the JSON form of value against a JSON Schema.
// RU: validateAgainst проверяет JSON-форму значения по схеме JSON Schema.
func validateAgainst(t *testing.T, schema json.RawMessage, value any) {
	t.Helper()
	var parsed jsonschema.Schema
	require.NoError(t, json.Unmarshal(schema, &parsed))
	resolved, err := parsed.Resolve(nil)
	require.NoError(t, err)
	encoded, err := json.Marshal(value)
	require.NoError(t, err)
	var instance any
	require.NoError(t, json.Unmarshal(encoded, &instance))
	require.NoError(t, resolved.Validate(instance), "value: %s", encoded)
}

func newPageServer(t *testing.T, contentType, fixtureName string) *httptest.Server {
	t.Helper()
	body, err := os.ReadFile("../fetch/testdata/" + fixtureName)
	require.NoError(t, err)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", contentType)
		_, _ = w.Write(body)
	}))
	t.Cleanup(srv.Close)
	return srv
}

func articleServer(t *testing.T) *httptest.Server {
	t.Helper()
	return newPageServer(t, "text/html; charset=utf-8", "article.html")
}

func bgCtx(t *testing.T) context.Context {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	t.Cleanup(cancel)
	return ctx
}

// EN: logSink collects log output of the server under test.
// RU: logSink собирает вывод журнала тестируемого сервера.
type logSink struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (l *logSink) Write(p []byte) (int, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.buf.Write(p)
}

func (l *logSink) String() string {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.buf.String()
}

func (l *logSink) logger() *slog.Logger { return slog.New(slog.NewTextHandler(l, nil)) }

func toolsFetchInput(url, session string) tools.FetchInput {
	return tools.FetchInput{URL: url, SessionID: session}
}

func toolsSearchInput(query string) tools.SearchInput { return tools.SearchInput{Query: query} }
