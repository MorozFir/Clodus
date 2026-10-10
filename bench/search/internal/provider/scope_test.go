package provider

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/MorozFir/clodus/bench/search/internal/question"
)

func TestEligible_FreeSetAndReasons(t *testing.T) {
	want := map[string]string{
		"searxng": "", "crawl4ai": "", "firecrawl": "", "local-extract": "", "arxiv": "", "openalex": "",
		"crossref": "", "github-search": "", "deepwiki": "", "context7": "",
		"builtin-websearch": "", "builtin-webfetch": "",
		"tavily": ReasonPaid, "exa": ReasonPaid, "brave": ReasonPaid, "perplexity-sonar": ReasonPaid,
		"serper": ReasonPaid, "jina-reader": ReasonPaid, "semantic-scholar": ReasonDeveloper,
	}
	seen := map[string]bool{}
	for _, c := range All(replayConfig("")) {
		seen[c.ID()] = true
		ok, why := Eligible(c)
		reason, known := want[c.ID()]
		if !known {
			t.Errorf("candidate %s is not classified by the test", c.ID())
			continue
		}
		if ok != (reason == "") || why != reason {
			t.Errorf("%s: Eligible = %v %q, want reason %q", c.ID(), ok, why, reason)
		}
	}
	for id := range want {
		if !seen[id] {
			t.Errorf("candidate %s is missing from All", id)
		}
	}
}

func TestGuardTransport_BlocksPaidHostsAndHidesQuery(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte("{}")) }))
	defer srv.Close()
	log := &RequestLog{}
	cl := &http.Client{Transport: GuardTransport{Log: log}}
	ctx := WithCall(context.Background(), "demo", "q-1")

	for _, u := range []string{"https://api.tavily.com/search", "https://s.jina.ai/?q=x", "https://api.semanticscholar.org/graph", "https://API.Exa.ai/search"} {
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
		if resp, err := cl.Do(req); err == nil {
			_ = resp.Body.Close()
			t.Errorf("%s was not blocked", u)
		}
	}
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, srv.URL+"/path?api_key=SECRET", nil)
	resp, err := cl.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()

	rows := log.Rows()
	if len(rows) != 5 {
		t.Fatalf("rows = %d, want 5", len(rows))
	}
	blocked := 0
	for _, r := range rows {
		if r.Blocked {
			blocked++
		}
		if strings.Contains(r.Path, "SECRET") || r.Candidate != "demo" || r.QuestionID != "q-1" {
			t.Errorf("unexpected row %+v", r)
		}
	}
	if blocked != 4 {
		t.Errorf("blocked = %d, want 4", blocked)
	}
	if a := AuditRequests(rows); !a.OK() || a.Blocked != 4 || a.Paid != 4 {
		t.Errorf("audit of blocked calls = %+v", a)
	}
}

func TestAuditRequests_FlagsPaidCallsAndRateExcess(t *testing.T) {
	t0 := time.Date(2026, 10, 10, 12, 0, 0, 0, time.UTC)
	var rows []Request
	for i := range 25 {
		rows = append(rows, Request{Host: "export.arxiv.org", Path: "/api/query", At: t0.Add(time.Duration(i) * time.Second)})
	}
	for i := range 3 {
		rows = append(rows, Request{Host: "api.github.com", Path: "/search/code", At: t0.Add(time.Duration(i) * 10 * time.Second)})
	}
	rows = append(rows, Request{Host: "api.brave.search.brave.com", Path: "/x", At: t0})
	rows = append(rows, Request{Host: "api.tavily.com", Path: "/search", At: t0, Candidate: "tavily"})
	a := AuditRequests(rows)
	if a.OK() {
		t.Fatal("audit accepted a paid call and a rate excess")
	}
	joined := strings.Join(a.Violations, "\n")
	for _, w := range []string{"export.arxiv.org: 25", "api.github.com/search/code: 3 "} {
		if w == "api.github.com/search/code: 3 " {
			if strings.Contains(joined, w) {
				t.Errorf("3 code searches in 20 s must stay within the limit: %s", joined)
			}
			continue
		}
		if !strings.Contains(joined, w) {
			t.Errorf("violations lack %q: %s", w, joined)
		}
	}
	if !strings.Contains(joined, "paid host called: api.tavily.com") {
		t.Errorf("violations lack the paid call: %s", joined)
	}
}

func TestFirecrawl_UsesConfiguredBaseURL(t *testing.T) {
	var gotPath string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotPath = r.URL.Path
		_, _ = w.Write([]byte(`{"data":[{"url":"https://go.dev/doc/go1.21","title":"Go 1.21","markdown":"Go 1.21 adds the built-in functions min and max."}]}`))
	}))
	defer srv.Close()
	cfg := Config{Getenv: func(k string) string {
		if k == "FIRECRAWL_URL" {
			return srv.URL + "/"
		}
		return ""
	}}
	c := newFirecrawl(cfg)
	if got := c.RequiredEnv(); len(got) != 1 || got[0] != "FIRECRAWL_URL" {
		t.Errorf("RequiredEnv = %v, want FIRECRAWL_URL only", got)
	}
	resp, err := c.Search(context.Background(), question.Question{ID: "web-01", Class: "web", Question: "Which Go release introduced min and max?"})
	if err != nil {
		t.Fatal(err)
	}
	if gotPath != "/v1/search" || len(resp.Items) != 1 || !strings.Contains(resp.Items[0].Snippet, "min and max") {
		t.Errorf("path=%q items=%+v", gotPath, resp.Items)
	}
}

func TestBestPassage_PicksKeywordDenseWindow(t *testing.T) {
	filler := strings.Repeat("unrelated words about nothing in particular. ", 40)
	text := filler + "Go 1.21 introduced the min and max built-in functions. " + filler
	got := bestPassage(text, []string{"Go", "min", "max", "introduced"}, 200)
	if !strings.Contains(got, "min and max") || len([]rune(got)) > 200 {
		t.Errorf("passage = %q", got)
	}
	if short := bestPassage("short text", []string{"x"}, 200); short != "short text" {
		t.Errorf("short passage = %q", short)
	}
}

func TestHTMLText_DropsScriptsAndMarkup(t *testing.T) {
	got := htmlText(`<html><head><style>p{}</style><script>var x=1</script></head><body><p>Hello &amp; <b>welcome</b></p></body></html>`)
	if got != "Hello & welcome" {
		t.Errorf("htmlText = %q", got)
	}
}

func TestParseCrawl4AI_AcceptsStringAndObjectMarkdown(t *testing.T) {
	body := []byte(`{"results":[
		{"url":"https://a.example/","success":true,"markdown":"plain markdown"},
		{"url":"https://b.example/","success":true,"markdown":{"raw_markdown":"raw","fit_markdown":"fit"}},
		{"url":"https://c.example/","success":false,"markdown":"ignored"}]}`)
	pages, err := parseCrawl4AI(body)
	if err != nil {
		t.Fatal(err)
	}
	if pages["https://a.example/"] != "plain markdown" || pages["https://b.example/"] != "fit" || len(pages) != 2 {
		t.Errorf("pages = %v", pages)
	}
}

func TestCrossref_ParsesWorks(t *testing.T) {
	cfg := replayConfig("")
	c := newCrossref(cfg)
	resp, err := c.Search(WithCall(context.Background(), "crossref", "papers-01"),
		question.Question{ID: "papers-01", Class: "papers", Question: "Attention Is All You Need Transformer"})
	if err != nil {
		t.Fatal(err)
	}
	if len(resp.Items) == 0 || resp.Items[0].Title == "" || !strings.HasPrefix(resp.Items[0].URL, "https://doi.org/") {
		t.Errorf("items = %+v", resp.Items)
	}
}
