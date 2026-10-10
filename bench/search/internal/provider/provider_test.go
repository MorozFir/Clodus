package provider

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/MorozFir/clodus/bench/search/internal/question"
)

const fixtures = "../../testdata/fixtures"

func replayConfig(captureDir string) Config {
	return Config{
		HTTP:       &http.Client{Transport: ReplayTransport{Dir: fixtures}},
		CaptureDir: captureDir,
		Getenv: func(k string) string {
			if strings.HasSuffix(k, "_URL") {
				return "http://replay.invalid"
			}
			return "test-key"
		},
	}
}

func TestCandidates_ParseFixtures(t *testing.T) {
	q := question.Question{ID: "code-01", Class: "code", Question: "Where is sync.OnceValue defined?", Repo: "golang/go"}
	for _, c := range All(replayConfig("../../testdata/captures")) {
		if _, capt := c.(capture); capt {
			continue
		}
		t.Run(c.ID(), func(t *testing.T) {
			resp, err := c.Search(WithCall(context.Background(), c.ID(), q.ID), q)
			if err != nil {
				t.Fatalf("Search: %v", err)
			}
			if len(resp.Items) == 0 {
				t.Fatal("no items parsed")
			}
			for _, it := range resp.Items {
				if !strings.HasPrefix(it.URL, "https://") {
					t.Errorf("item URL %q is not https", it.URL)
				}
			}
			if len(resp.Raw) == 0 {
				t.Error("raw response is empty")
			}
		})
	}
}

func TestCandidates_SpecificFields(t *testing.T) {
	q := question.Question{ID: "web-01", Class: "web", Question: "Which Go release introduced min and max?"}
	call := func(c Candidate) Response {
		t.Helper()
		resp, err := c.Search(WithCall(context.Background(), c.ID(), q.ID), q)
		if err != nil {
			t.Fatalf("%s: %v", c.ID(), err)
		}
		return resp
	}
	cfg := replayConfig("")
	if r := call(newExa(cfg)); r.CostUSD == nil || *r.CostUSD != 0.007 {
		t.Errorf("exa cost = %v, want 0.007", r.CostUSD)
	}
	if r := call(newPerplexity(cfg)); len(r.Items) != 2 || r.Answer == "" || r.CostUSD == nil {
		t.Errorf("perplexity: items=%d answer=%q cost=%v", len(r.Items), r.Answer, r.CostUSD)
	}
	if r := call(newTavily(cfg)); r.Answer == "" {
		t.Error("tavily answer is empty")
	}
	if r := call(newSerper(cfg)); r.Answer == "" {
		t.Error("serper answer box is empty")
	}
	if r := call(newContext7(cfg)); len(r.Items) < 2 || !strings.HasPrefix(r.Items[0].URL, "https://github.com/golangci/") || r.Items[0].Title != "Minimal v2 config and default linters group" {
		t.Errorf("context7 items = %+v", r.Items)
	}
	if r := call(newGitHub(cfg)); len(r.Items) < 2 {
		t.Errorf("github items = %d, want repository and code hits", len(r.Items))
	}
	if r := call(newOpenAlex(cfg)); !strings.Contains(r.Items[0].Snippet, " ") {
		t.Errorf("openalex abstract was not rebuilt: %q", r.Items[0].Snippet)
	}
}

func TestDeepWiki_AppliesOnlyWithRepo(t *testing.T) {
	d := newDeepWiki(replayConfig("")).(Applicable)
	if ok, why := d.Applies(question.Question{}); ok || why == "" {
		t.Errorf("Applies without repo = %v %q", ok, why)
	}
	if ok, _ := d.Applies(question.Question{Repo: "golang/go"}); !ok {
		t.Error("Applies with repo = false")
	}
}

func TestCapture(t *testing.T) {
	c := newCapture(replayConfig("../../testdata/captures"), "builtin-websearch")
	if !c.ReferenceOnly() {
		t.Fatal("capture must be reference-only")
	}
	ap := c.(Applicable)
	if ok, _ := ap.Applies(question.Question{ID: "web-01"}); !ok {
		t.Fatal("web-01 capture should exist")
	}
	if ok, why := ap.Applies(question.Question{ID: "web-02"}); ok || why == "" {
		t.Errorf("web-02: ok=%v why=%q", ok, why)
	}
	resp, err := c.Search(context.Background(), question.Question{ID: "web-01"})
	if err != nil || len(resp.Items) != 1 || resp.LatencyMS == nil || *resp.LatencyMS != 1800 {
		t.Fatalf("Search = %+v, %v", resp, err)
	}
	none := newCapture(Config{}, "builtin-webfetch").(Applicable)
	if ok, why := none.Applies(question.Question{ID: "web-01"}); ok || !strings.Contains(why, "no capture directory") {
		t.Errorf("without directory: ok=%v why=%q", ok, why)
	}
}

func TestCaller_RetriesOnceOn429(t *testing.T) {
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		if hits.Add(1) == 1 {
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		_, _ = w.Write([]byte(`{"ok":true}`))
	}))
	defer srv.Close()
	c := &Caller{HTTP: srv.Client(), Backoff: time.Millisecond}
	req, _ := http.NewRequestWithContext(context.Background(), http.MethodGet, srv.URL, nil)
	rep, err := c.Do(context.Background(), req)
	if err != nil {
		t.Fatalf("Do: %v", err)
	}
	if rep.Attempts != 2 || hits.Load() != 2 {
		t.Errorf("attempts=%d hits=%d, want 2", rep.Attempts, hits.Load())
	}
}

func TestCaller_SecondTooManyRequestsIsError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusTooManyRequests)
	}))
	defer srv.Close()
	c := &Caller{HTTP: srv.Client(), Backoff: time.Millisecond}
	req, _ := http.NewRequestWithContext(context.Background(), http.MethodGet, srv.URL, nil)
	_, err := c.Do(context.Background(), req)
	if !IsStatus(err, http.StatusTooManyRequests) {
		t.Fatalf("err = %v, want 429 status error", err)
	}
}

func TestCaller_RewindsBodyOnRetry(t *testing.T) {
	var bodies []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b := make([]byte, 16)
		n, _ := r.Body.Read(b)
		bodies = append(bodies, string(b[:n]))
		if len(bodies) == 1 {
			w.WriteHeader(http.StatusTooManyRequests)
			return
		}
		_, _ = w.Write([]byte(`{}`))
	}))
	defer srv.Close()
	c := &Caller{HTTP: srv.Client(), Backoff: time.Millisecond}
	req, err := jsonRequest(context.Background(), http.MethodPost, srv.URL, []byte(`{"q":1}`), nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := c.Do(context.Background(), req); err != nil {
		t.Fatal(err)
	}
	if len(bodies) != 2 || bodies[0] != bodies[1] || bodies[0] == "" {
		t.Errorf("bodies = %q", bodies)
	}
}

func TestCaller_TruncatesLargeBody(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(strings.Repeat("x", 100)))
	}))
	defer srv.Close()
	c := &Caller{HTTP: srv.Client(), MaxBytes: 10}
	req, _ := http.NewRequestWithContext(context.Background(), http.MethodGet, srv.URL, nil)
	rep, err := c.Do(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	if !rep.Truncated || len(rep.Body) != 10 {
		t.Errorf("truncated=%v len=%d", rep.Truncated, len(rep.Body))
	}
}

func TestCaller_ServerErrorIsStatusError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, "boom", http.StatusBadGateway)
	}))
	defer srv.Close()
	c := &Caller{HTTP: srv.Client()}
	req, _ := http.NewRequestWithContext(context.Background(), http.MethodGet, srv.URL, nil)
	if _, err := c.Do(context.Background(), req); !IsStatus(err, http.StatusBadGateway) {
		t.Fatalf("err = %v", err)
	}
}

func TestMCPClient_JSONAndSSE(t *testing.T) {
	var sessions []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		sessions = append(sessions, r.Header.Get("Mcp-Session-Id"))
		b := make([]byte, 4096)
		n, _ := r.Body.Read(b)
		body := string(b[:n])
		switch {
		case strings.Contains(body, `"initialize"`):
			w.Header().Set("Mcp-Session-Id", "s1")
			_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":1,"result":{}}`))
		case strings.Contains(body, "notifications/initialized"):
			w.WriteHeader(http.StatusAccepted)
		default:
			w.Header().Set("Content-Type", "text/event-stream")
			_, _ = w.Write([]byte("event: message\ndata: {\"jsonrpc\":\"2.0\",\"id\":2,\"result\":{\"content\":[{\"type\":\"text\",\"text\":\"hello\"}]}}\n\n"))
		}
	}))
	defer srv.Close()
	cl := newMCPClient(srv.URL, &Caller{HTTP: srv.Client()}, nil)
	cl.init(context.Background())
	text, err := cl.callTool(context.Background(), "ask_question", map[string]any{"question": "q"})
	if err != nil || text != "hello" {
		t.Fatalf("callTool = %q, %v", text, err)
	}
	if sessions[len(sessions)-1] != "s1" {
		t.Errorf("session id was not propagated: %v", sessions)
	}
	if len(cl.rawBytes()) == 0 {
		t.Error("raw tool result was not kept")
	}
}

func TestMCPClient_ToleratesServerWithoutHandshake(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b := make([]byte, 4096)
		n, _ := r.Body.Read(b)
		if strings.Contains(string(b[:n]), `"tools/call"`) {
			_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":1,"result":{"content":[{"type":"text","text":"ok"}]}}`))
			return
		}
		_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":1,"error":{"code":-32601,"message":"method not found"}}`))
	}))
	defer srv.Close()
	cl := newMCPClient(srv.URL, &Caller{HTTP: srv.Client()}, nil)
	cl.init(context.Background())
	cl.nextID = 0
	if text, err := cl.callTool(context.Background(), "t", nil); err != nil || text != "ok" {
		t.Fatalf("callTool = %q, %v", text, err)
	}
}

func TestMCPClient_ToolError(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":1,"result":{"isError":true,"content":[{"type":"text","text":"repo not found"}]}}`))
	}))
	defer srv.Close()
	cl := newMCPClient(srv.URL, &Caller{HTTP: srv.Client()}, nil)
	if _, err := cl.callTool(context.Background(), "t", nil); err == nil || !strings.Contains(err.Error(), "repo not found") {
		t.Fatalf("err = %v", err)
	}
}

func TestKeywords(t *testing.T) {
	got := Keywords("What is the maximum size of a SQLite database file?", 4)
	want := []string{"maximum", "size", "SQLite", "database"}
	if strings.Join(got, ",") != strings.Join(want, ",") {
		t.Errorf("Keywords = %v, want %v", got, want)
	}
}

func TestMissingEnv(t *testing.T) {
	env := map[string]string{"TAVILY_API_KEY": " "}
	missing := MissingEnv(newTavily(Config{}), func(k string) string { return env[k] })
	if len(missing) != 1 || missing[0] != "TAVILY_API_KEY" {
		t.Errorf("missing = %v", missing)
	}
}

func TestReplay_FailsWithoutFixture(t *testing.T) {
	cfg := replayConfig("")
	q := question.Question{ID: "web-01", Class: "web", Question: "q"}
	cfg.HTTP = &http.Client{Transport: ReplayTransport{Dir: t.TempDir()}}
	if _, err := newBrave(cfg).Search(WithCall(context.Background(), "brave", q.ID), q); err == nil {
		t.Fatal("want error for a missing fixture")
	}
}

func TestOpenAlexQuery_StripsWildcards(t *testing.T) {
	if got := openAlexQuery("Which paper? Is it *new*?"); got != "Which paper Is it new" {
		t.Errorf("openAlexQuery = %q", got)
	}
}
