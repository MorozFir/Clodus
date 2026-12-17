package free_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/providers/free"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: Credential values used by the tests; they must never appear in logs or errors.
// RU: Значения секретов, используемые в тестах; они не должны попадать в журналы и ошибки.
const (
	context7Key = "c7key-secret-7731"
	githubToken = "ghtok-secret-4412"
)

// EN: readFixture returns the bytes of a recorded response from testdata.
// RU: readFixture возвращает байты записанного ответа из testdata.
func readFixture(t testing.TB, name string) []byte {
	t.Helper()
	data, err := os.ReadFile(filepath.Join("testdata", name))
	require.NoError(t, err)
	return data
}

// EN: fixtureText returns the first text content of a recorded MCP tool result.
// RU: fixtureText возвращает первый текстовый фрагмент записанного результата инструмента MCP.
func fixtureText(t testing.TB, name string) string {
	t.Helper()
	var doc struct {
		Content []struct {
			Text string `json:"text"`
		} `json:"content"`
	}
	require.NoError(t, json.Unmarshal(readFixture(t, name), &doc))
	require.NotEmpty(t, doc.Content)
	return doc.Content[0].Text
}

// EN: reqRecord is one request seen by a fake server.
// RU: reqRecord - один запрос, полученный поддельным сервером.
type reqRecord struct {
	Method string
	Path   string
	Query  url.Values
	Header http.Header
	Body   string
}

// EN: reqLog records the requests that pass through a wrapped handler.
// RU: reqLog записывает запросы, проходящие через обернутый обработчик.
type reqLog struct {
	mu   sync.Mutex
	recs []reqRecord
}

func (l *reqLog) wrap(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		r.Body = io.NopCloser(bytes.NewReader(body))
		l.mu.Lock()
		l.recs = append(l.recs, reqRecord{Method: r.Method, Path: r.URL.Path, Query: r.URL.Query(), Header: r.Header.Clone(), Body: string(body)})
		l.mu.Unlock()
		h.ServeHTTP(w, r)
	})
}

func (l *reqLog) all() []reqRecord {
	l.mu.Lock()
	defer l.mu.Unlock()
	return append([]reqRecord(nil), l.recs...)
}

func (l *reqLog) byPath(path string) []reqRecord {
	var out []reqRecord
	for _, r := range l.all() {
		if r.Path == path {
			out = append(out, r)
		}
	}
	return out
}

// EN: newHTTPServer starts a recording server and stops it at the end of the test.
// RU: newHTTPServer запускает записывающий сервер и останавливает его по окончании теста.
func newHTTPServer(t testing.TB, h http.Handler) (*httptest.Server, *reqLog) {
	t.Helper()
	log := &reqLog{}
	srv := httptest.NewServer(log.wrap(h))
	t.Cleanup(func() {
		srv.CloseClientConnections()
		srv.Close()
	})
	return srv, log
}

// EN: toolReply is the canned answer of a fake MCP tool.
// RU: toolReply - заготовленный ответ поддельного инструмента MCP.
type toolReply struct {
	text    string
	isError bool
}

type toolCall struct {
	name string
	args map[string]string
}

// EN: mcpFake is an in-process MCP server behind httptest.
// RU: mcpFake - MCP-сервер в процессе теста за httptest.
type mcpFake struct {
	srv   *httptest.Server
	log   *reqLog
	mu    sync.Mutex
	calls []toolCall
}

type askIn struct {
	RepoName string `json:"repoName"`
	Question string `json:"question"`
}

type resolveIn struct {
	Query       string `json:"query"`
	LibraryName string `json:"libraryName"`
}

type docsIn struct {
	LibraryID string `json:"libraryId"`
	Query     string `json:"query"`
}

func (m *mcpFake) record(name string, args map[string]string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.calls = append(m.calls, toolCall{name: name, args: args})
}

func (m *mcpFake) toolCalls() []toolCall {
	m.mu.Lock()
	defer m.mu.Unlock()
	return append([]toolCall(nil), m.calls...)
}

func (m *mcpFake) endpoint() string { return m.srv.URL + "/mcp" }

func result(r toolReply) *mcp.CallToolResult {
	return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: r.text}}, IsError: r.isError}
}

// EN: newMCPFake serves the tools that have a reply; other tools are unknown to the server.
// RU: newMCPFake обслуживает инструменты, для которых задан ответ; остальные серверу неизвестны.
func newMCPFake(t testing.TB, replies map[string]toolReply) *mcpFake {
	t.Helper()
	m := &mcpFake{}
	server := mcp.NewServer(&mcp.Implementation{Name: "fake", Version: "0.0.1"}, nil)
	if r, ok := replies["ask_wiki_question"]; ok {
		mcp.AddTool(server, &mcp.Tool{Name: "ask_wiki_question", Description: "ask"}, func(_ context.Context, _ *mcp.CallToolRequest, in askIn) (*mcp.CallToolResult, any, error) {
			m.record("ask_wiki_question", map[string]string{"repoName": in.RepoName, "question": in.Question})
			return result(r), nil, nil
		})
	}
	if r, ok := replies["resolve-library-id"]; ok {
		mcp.AddTool(server, &mcp.Tool{Name: "resolve-library-id", Description: "resolve"}, func(_ context.Context, _ *mcp.CallToolRequest, in resolveIn) (*mcp.CallToolResult, any, error) {
			m.record("resolve-library-id", map[string]string{"query": in.Query, "libraryName": in.LibraryName})
			return result(r), nil, nil
		})
	}
	if r, ok := replies["query-docs"]; ok {
		mcp.AddTool(server, &mcp.Tool{Name: "query-docs", Description: "docs"}, func(_ context.Context, _ *mcp.CallToolRequest, in docsIn) (*mcp.CallToolResult, any, error) {
			m.record("query-docs", map[string]string{"libraryId": in.LibraryID, "query": in.Query})
			return result(r), nil, nil
		})
	}
	m.log = &reqLog{}
	mux := http.NewServeMux()
	mux.Handle("/mcp", m.log.wrap(mcp.NewStreamableHTTPHandler(func(*http.Request) *mcp.Server { return server }, nil)))
	m.srv = httptest.NewServer(mux)
	t.Cleanup(func() {
		m.srv.CloseClientConnections()
		m.srv.Close()
	})
	return m
}

// EN: client returns an HTTP client with its own transport, so a test can close the idle connections it leaves.
// RU: client возвращает HTTP-клиент с собственным транспортом, чтобы тест мог закрыть оставленные простаивающие соединения.
func client() (*http.Client, *http.Transport) {
	tr := &http.Transport{}
	return &http.Client{Transport: tr}, tr
}

// EN: hangServer answers nothing (mode headers) or only the start of a body (mode body) and then waits.
// RU: hangServer не отвечает (режим headers) или отправляет только начало тела (режим body) и затем ждет.
type hangServer struct {
	srv    *httptest.Server
	active atomic.Int64
}

const (
	hangHeaders = "headers"
	hangBody    = "body"
)

func newHangServer(t testing.TB, mode, ctype, partial string) *hangServer {
	t.Helper()
	h := &hangServer{}
	release := make(chan struct{})
	h.srv = httptest.NewUnstartedServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if mode == hangBody {
			w.Header().Set("Content-Type", ctype)
			w.WriteHeader(http.StatusOK)
			_, _ = io.WriteString(w, partial)
			if f, ok := w.(http.Flusher); ok {
				f.Flush()
			}
		}
		// EN: Drain the request body so net/http can detect client disconnects and Close does not block.
		// RU: Вычитываем тело запроса, чтобы net/http обнаруживал разрыв соединения клиентом и Close не блокировался.
		_, _ = io.Copy(io.Discard, r.Body)
		select {
		case <-r.Context().Done():
		case <-release:
		}
	}))
	h.srv.Config.ConnState = func(_ net.Conn, s http.ConnState) {
		switch s {
		case http.StateNew:
			h.active.Add(1)
		case http.StateClosed, http.StateHijacked:
			h.active.Add(-1)
		}
	}
	h.srv.Start()
	t.Cleanup(func() {
		close(release)
		h.srv.CloseClientConnections()
		h.srv.Close()
	})
	return h
}

// EN: Failure kinds of the failing HTTP server.
// RU: Виды сбоев падающего HTTP-сервера.
const (
	failStatus  = "status500"
	failReset   = "reset"
	failGarbage = "garbage"
)

// EN: newFailingServer answers every request with a failure whose body echoes the request, query included.
// RU: newFailingServer отвечает на каждый запрос сбоем, тело которого повторяет запрос вместе с запросом поиска.
func newFailingServer(t testing.TB, kind string) *httptest.Server {
	t.Helper()
	srv, _ := newHTTPServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		echo := r.URL.String() + " " + string(body)
		switch kind {
		case failStatus:
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = io.WriteString(w, "failure for "+echo)
		case failGarbage:
			w.Header().Set("Content-Type", "text/plain")
			_, _ = io.WriteString(w, "<<not a payload>> "+echo)
		case failReset:
			hj, ok := w.(http.Hijacker)
			if !ok {
				return
			}
			conn, _, err := hj.Hijack()
			if err == nil {
				_ = conn.Close()
			}
		}
	}))
	return srv
}

// EN: adapterCase describes how to build and call one adapter against a fake base address.
// RU: adapterCase описывает, как построить и вызвать один адаптер против поддельного базового адреса.
type adapterCase struct {
	name    string
	id      string
	isMCP   bool
	ctype   string
	partial string
	class   provider.Class
	build   func(base string, opts ...free.Option) provider.Provider
}

func (c adapterCase) query(text, lib string) provider.Query {
	return provider.Query{Class: c.class, Text: text, Library: lib, Limit: 3}
}

func adapterCases() []adapterCase {
	return []adapterCase{
		{
			name: "arxiv", id: "arxiv", class: provider.ClassPaper, ctype: "application/atom+xml", partial: "<?xml version='1.0'?><feed xmlns=\"http://www.w3.org/2005/Atom\">",
			build: func(base string, opts ...free.Option) provider.Provider {
				return free.NewArxiv(append(opts, free.WithBaseURL(base))...)
			},
		},
		{
			name: "deepwiki", id: "deepwiki", isMCP: true, class: provider.ClassDocs, ctype: "text/event-stream", partial: ": open\n\n",
			build: func(base string, opts ...free.Option) provider.Provider {
				return free.NewDeepWiki(append(opts, free.WithEndpoint(base+"/mcp"))...)
			},
		},
		{
			name: "context7", id: "context7", isMCP: true, class: provider.ClassDocs, ctype: "text/event-stream", partial: ": open\n\n",
			build: func(base string, opts ...free.Option) provider.Provider {
				r := &testutil.Resolver{Values: map[string]string{"context7-api-key": context7Key}}
				return free.NewContext7(r, append(opts, free.WithEndpoint(base+"/mcp"))...)
			},
		},
		{
			name: "github-search", id: "github-search", class: provider.ClassCode, ctype: "application/json", partial: "{\"items\":[",
			build: func(base string, opts ...free.Option) provider.Provider {
				r := &testutil.Resolver{Values: map[string]string{"github-token": githubToken}}
				return free.NewGitHubSearch(r, append(opts, free.WithBaseURL(base))...)
			},
		},
	}
}

// EN: captureHandler is a slog handler that keeps every record as flat text and as attributes.
// RU: captureHandler - обработчик slog, который хранит каждую запись как плоский текст и как атрибуты.
type captureHandler struct {
	store *captureStore
	attrs []slog.Attr
}

type captureStore struct {
	mu   sync.Mutex
	recs []capturedRecord
}

type capturedRecord struct {
	text  string
	attrs map[string]string
}

func newCapture() (*slog.Logger, *captureStore) {
	s := &captureStore{}
	return slog.New(&captureHandler{store: s}), s
}

func (h *captureHandler) Enabled(context.Context, slog.Level) bool { return true }

func (h *captureHandler) Handle(_ context.Context, r slog.Record) error {
	rec := capturedRecord{attrs: map[string]string{}}
	var sb strings.Builder
	sb.WriteString(r.Message)
	add := func(a slog.Attr) {
		v := a.Value.Resolve().String()
		rec.attrs[a.Key] = v
		fmt.Fprintf(&sb, " %s=%s", a.Key, v)
	}
	for _, a := range h.attrs {
		add(a)
	}
	r.Attrs(func(a slog.Attr) bool { add(a); return true })
	rec.text = sb.String()
	h.store.mu.Lock()
	h.store.recs = append(h.store.recs, rec)
	h.store.mu.Unlock()
	return nil
}

func (h *captureHandler) WithAttrs(a []slog.Attr) slog.Handler {
	return &captureHandler{store: h.store, attrs: append(append([]slog.Attr(nil), h.attrs...), a...)}
}

func (h *captureHandler) WithGroup(string) slog.Handler { return h }

func (s *captureStore) records() []capturedRecord {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]capturedRecord(nil), s.recs...)
}

// EN: hasProvider reports whether some record carries the provider attribute with the id.
// RU: hasProvider сообщает, есть ли запись с атрибутом provider, равным id.
func (s *captureStore) hasProvider(id string) bool {
	for _, r := range s.records() {
		if r.attrs["provider"] == id {
			return true
		}
	}
	return false
}

// EN: leaks returns the forbidden values found in any record.
// RU: leaks возвращает запрещенные значения, найденные в любой записи.
func (s *captureStore) leaks(forbidden ...string) []string {
	var out []string
	for _, r := range s.records() {
		for _, f := range forbidden {
			if strings.Contains(r.text, f) {
				out = append(out, f)
			}
		}
	}
	return out
}

// EN: forbiddenFor lists the raw and URL-escaped forms of the query values and the credentials.
// RU: forbiddenFor перечисляет исходные и экранированные для URL формы значений запроса и секретов.
func forbiddenFor(text, lib string) []string {
	return []string{
		text, url.QueryEscape(text), url.PathEscape(text),
		lib, url.QueryEscape(lib), url.PathEscape(lib),
		context7Key, githubToken,
	}
}

func containsAny(s string, subs []string) (string, bool) {
	for _, sub := range subs {
		if sub != "" && strings.Contains(s, sub) {
			return sub, true
		}
	}
	return "", false
}

// EN: recordedCase is an adapter wired to a fake server that serves the recorded responses.
// RU: recordedCase - адаптер, подключенный к поддельному серверу с записанными ответами.
type recordedCase struct {
	id string
	p  provider.Provider
	q  provider.Query
}

// EN: newRecorded builds the four adapters against fake servers that replay the recorded responses.
// RU: newRecorded строит четыре адаптера против поддельных серверов, воспроизводящих записанные ответы.
func newRecorded(t testing.TB) []recordedCase {
	t.Helper()
	feed := readFixture(t, "arxiv-feed.xml")
	arxivSrv, _ := newHTTPServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/atom+xml")
		_, _ = w.Write(feed)
	}))
	dw := newMCPFake(t, map[string]toolReply{"ask_wiki_question": {text: fixtureText(t, "deepwiki-answer.json")}})
	c7 := newMCPFake(t, map[string]toolReply{
		"resolve-library-id": {text: fixtureText(t, "context7-resolve.json")},
		"query-docs":         {text: fixtureText(t, "context7-docs.json")},
	})
	repos, code := readFixture(t, "github-repositories.json"), readFixture(t, "github-code.json")
	ghSrv, _ := newHTTPServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/search/code" {
			_, _ = w.Write(code)
			return
		}
		_, _ = w.Write(repos)
	}))
	cases := adapterCases()
	bases := map[string]string{"arxiv": arxivSrv.URL, "deepwiki": dw.srv.URL, "context7": c7.srv.URL, "github-search": ghSrv.URL}
	libs := map[string]string{"deepwiki": "golang/go", "context7": "golangci-lint"}
	out := make([]recordedCase, 0, len(cases))
	for _, c := range cases {
		q := c.query("transformer", libs[c.id])
		q.Limit = 0
		out = append(out, recordedCase{id: c.id, p: c.build(bases[c.id]), q: q})
	}
	return out
}
