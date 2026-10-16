package harness

import (
	"context"
	"errors"
	"net/http"
	"path/filepath"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/MorozFir/clodus/bench/search/internal/provider"
	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

const (
	questionsDir = "../../../../memory-bank/intents/researcher-agent/research/benchmark/questions"
	fixturesDir  = "../../testdata/fixtures"
	capturesDir  = "../../testdata/captures"
)

func loadSet(t *testing.T) []question.Question {
	t.Helper()
	qs, err := question.Load(questionsDir)
	if err != nil {
		t.Fatal(err)
	}
	return qs
}

func dryRun(t *testing.T, out string, getenv func(string) string) (record.Manifest, []record.Result, []record.Exclusion) {
	t.Helper()
	cfg := provider.Config{
		HTTP:       &http.Client{Transport: provider.ReplayTransport{Dir: fixturesDir}},
		CaptureDir: capturesDir,
		Getenv:     getenv,
	}
	man, err := Run(context.Background(), Options{
		OutDir: out, Questions: loadSet(t), Classes: question.Classes, Candidates: provider.All(cfg),
		Getenv: getenv, Replay: true,
	})
	if err != nil {
		t.Fatalf("Run: %v", err)
	}
	dir := filepath.Join(out, man.RunID)
	res, err := record.ReadAll[record.Result](filepath.Join(dir, ResultsFile))
	if err != nil {
		t.Fatal(err)
	}
	ex, err := record.ReadAll[record.Exclusion](filepath.Join(dir, ExclusionsFile))
	if err != nil {
		t.Fatal(err)
	}
	return man, res, ex
}

func noEnv(string) string { return "" }

func TestDryRun_ZeroKeys(t *testing.T) {
	man, res, ex := dryRun(t, t.TempDir(), noEnv)

	keyed := map[string]bool{
		"tavily": true, "exa": true, "brave": true, "perplexity-sonar": true, "serper": true,
		"jina-reader": true, "firecrawl": true, "github-search": true,
	}
	excluded := map[string]bool{}
	for _, e := range ex {
		if keyed[e.Candidate] && strings.HasPrefix(e.Reason, "missing credentials: ") && e.QuestionID == "" {
			excluded[e.Candidate] = true
		}
	}
	for c := range keyed {
		if !excluded[c] {
			t.Errorf("no credentials exclusion for keyed candidate %s", c)
		}
	}
	got := map[string]int{}
	for _, r := range res {
		if keyed[r.Candidate] {
			t.Errorf("keyed candidate %s produced a result", r.Candidate)
		}
		if r.Status != record.StatusOK {
			t.Errorf("%s/%s: status %s: %s", r.Candidate, r.QuestionID, r.Status, r.Error)
		}
		got[r.Candidate]++
	}
	for _, c := range []string{"searxng", "arxiv", "openalex", "crossref", "semantic-scholar", "context7", "deepwiki", "builtin-websearch"} {
		if got[c] == 0 {
			t.Errorf("keyless candidate %s has no results", c)
		}
	}
	if got["searxng"] != len(loadSet(t)) {
		t.Errorf("searxng results = %d, want one per question", got["searxng"])
	}
	if got["arxiv"] != 10 || got["context7"] != 10 {
		t.Errorf("arxiv=%d context7=%d, want one per applicable question (10 each)", got["arxiv"], got["context7"])
	}
	if man.Results != len(res) || man.Exclusions != len(ex) || man.Errors != 0 {
		t.Errorf("manifest %+v does not match files (%d results, %d exclusions)", man, len(res), len(ex))
	}
	for _, r := range res {
		if r.Candidate == "builtin-websearch" && (!r.ReferenceOnly || r.QuestionID != "web-01" || r.LatencyMS != 1800) {
			t.Errorf("builtin result = %+v", r)
		}
		if r.ResponseSHA256 == "" || r.Attempts < 1 || r.Schema != record.SchemaResult {
			t.Errorf("incomplete record: %+v", r)
		}
	}
	var noCapture, noRepo bool
	for _, e := range ex {
		noCapture = noCapture || (e.Candidate == "builtin-websearch" && e.QuestionID == "web-02" && e.ReferenceOnly)
		noRepo = noRepo || (e.Candidate == "deepwiki" && strings.Contains(e.Reason, "repository scope"))
	}
	if !noCapture || !noRepo {
		t.Errorf("missing per-question exclusions: capture=%v repo=%v", noCapture, noRepo)
	}
}

func TestRerun_SameSchemaDifferentRunID(t *testing.T) {
	out := t.TempDir()
	m1, r1, e1 := dryRun(t, out, noEnv)
	m2, r2, e2 := dryRun(t, out, noEnv)
	if m1.RunID == m2.RunID {
		t.Fatalf("run ids are equal: %s", m1.RunID)
	}
	if len(r1) != len(r2) || len(e1) != len(e2) || m1.QuestionSetSHA != m2.QuestionSetSHA {
		t.Errorf("reruns differ in shape: %d/%d results, %d/%d exclusions", len(r1), len(r2), len(e1), len(e2))
	}
	byKey := func(r []record.Result) {
		sort.Slice(r, func(i, j int) bool { return r[i].Candidate+r[i].QuestionID < r[j].Candidate+r[j].QuestionID })
	}
	byKey(r1)
	byKey(r2)
	for i := range r1 {
		if r1[i].Candidate != r2[i].Candidate || r1[i].QuestionID != r2[i].QuestionID || r1[i].ResponseSHA256 != r2[i].ResponseSHA256 {
			t.Fatalf("record %d differs between reruns", i)
		}
		if r1[i].RunID == r2[i].RunID {
			t.Fatalf("record %d has the same run id", i)
		}
	}
}

func TestDryRun_WithKeyRunsKeyedCandidate(t *testing.T) {
	env := func(k string) string {
		if k == "BRAVE_API_KEY" {
			return "brave-secret"
		}
		return ""
	}
	_, res, ex := dryRun(t, t.TempDir(), env)
	n := 0
	for _, r := range res {
		if r.Candidate == "brave" {
			n++
		}
	}
	if n != len(loadSet(t)) {
		t.Errorf("brave results = %d, want %d", n, len(loadSet(t)))
	}
	for _, e := range ex {
		if e.Candidate == "brave" && strings.Contains(e.Reason, "missing credentials") {
			t.Error("brave must not be excluded when its key is set")
		}
	}
}

type fake struct {
	id      string
	classes []string
	env     []string
	cost    float64
	search  func(q question.Question) (provider.Response, error)
	calls   int
}

func (f *fake) ID() string            { return f.id }
func (f *fake) Classes() []string     { return f.classes }
func (f *fake) RequiredEnv() []string { return f.env }
func (f *fake) CostPerQuery() float64 { return f.cost }
func (f *fake) ReferenceOnly() bool   { return false }
func (f *fake) Search(_ context.Context, q question.Question) (provider.Response, error) {
	f.calls++
	return f.search(q)
}

func runFakes(t *testing.T, opts Options) (record.Manifest, []record.Result, []record.Exclusion) {
	t.Helper()
	opts.OutDir = t.TempDir()
	opts.Questions = loadSet(t)
	if opts.Classes == nil {
		opts.Classes = []string{question.ClassWeb}
	}
	man, err := Run(context.Background(), opts)
	if err != nil {
		t.Fatal(err)
	}
	dir := filepath.Join(opts.OutDir, man.RunID)
	res, _ := record.ReadAll[record.Result](filepath.Join(dir, ResultsFile))
	ex, _ := record.ReadAll[record.Exclusion](filepath.Join(dir, ExclusionsFile))
	return man, res, ex
}

func TestRun_ErrorsAreRedactedAndFree(t *testing.T) {
	f := &fake{
		id: "f", classes: []string{"web"}, env: []string{"F_KEY"}, cost: 0.01,
		search: func(question.Question) (provider.Response, error) {
			return provider.Response{Attempts: 2}, errors.New("GET https://x?key=s3cret failed")
		},
	}
	_, res, _ := runFakes(t, Options{Candidates: []provider.Candidate{f}, Getenv: func(string) string { return "s3cret" }})
	if len(res) == 0 {
		t.Fatal("no results")
	}
	for _, r := range res {
		if r.Status != record.StatusError || strings.Contains(r.Error, "s3cret") || r.CostUSD != 0 || r.Attempts != 2 {
			t.Fatalf("result = %+v", r)
		}
	}
}

func TestRun_BudgetStopsPaidCalls(t *testing.T) {
	f := &fake{
		id: "f", classes: []string{"web"}, cost: 0.01,
		search: func(question.Question) (provider.Response, error) { return provider.Response{Attempts: 1}, nil },
	}
	man, res, ex := runFakes(t, Options{Candidates: []provider.Candidate{f}, Getenv: noEnv, BudgetUSD: 0.035})
	if len(res) != 3 || f.calls != 3 {
		t.Errorf("results=%d calls=%d, want 3", len(res), f.calls)
	}
	exhausted := 0
	for _, e := range ex {
		if e.Reason == "budget exhausted" {
			exhausted++
		}
	}
	if exhausted != 7 || man.EstimatedCost > 0.035 {
		t.Errorf("exhausted=%d cost=%v", exhausted, man.EstimatedCost)
	}
}

func TestRun_NotApplicableClassIsExcluded(t *testing.T) {
	f := &fake{
		id: "papers-only", classes: []string{"papers"},
		search: func(question.Question) (provider.Response, error) { return provider.Response{}, nil },
	}
	_, res, ex := runFakes(t, Options{Candidates: []provider.Candidate{f}, Getenv: noEnv})
	if len(res) != 0 || f.calls != 0 || len(ex) != 1 || !strings.Contains(ex[0].Reason, "not applicable") {
		t.Errorf("results=%d calls=%d exclusions=%+v", len(res), f.calls, ex)
	}
}

func TestRun_TruncationFlagAndEmptyItems(t *testing.T) {
	f := &fake{
		id: "f", classes: []string{"web"},
		search: func(question.Question) (provider.Response, error) {
			return provider.Response{Truncated: true, Raw: []byte("x"), Attempts: 1}, nil
		},
	}
	_, res, _ := runFakes(t, Options{Candidates: []provider.Candidate{f}, Getenv: noEnv})
	for _, r := range res {
		if !r.Truncated || r.Items == nil {
			t.Fatalf("result = %+v", r)
		}
	}
}

type throttledFake struct{ fake }

func (*throttledFake) MinInterval() time.Duration { return 2 * time.Second }

func TestRun_ThrottleBetweenQuestions(t *testing.T) {
	f := &throttledFake{fake{
		id: "t", classes: []string{"web"},
		search: func(question.Question) (provider.Response, error) { return provider.Response{Attempts: 1}, nil },
	}}
	var pauses []time.Duration
	runFakes(t, Options{
		Candidates: []provider.Candidate{f}, Getenv: noEnv,
		Pause: func(_ context.Context, d time.Duration) error { pauses = append(pauses, d); return nil },
	})
	if len(pauses) != 9 {
		t.Errorf("pauses = %d, want 9 (between 10 questions)", len(pauses))
	}
}

func TestRun_ContextCancelled(t *testing.T) {
	f := &fake{
		id: "f", classes: []string{"web"},
		search: func(question.Question) (provider.Response, error) { return provider.Response{}, nil },
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	_, err := Run(ctx, Options{
		OutDir: t.TempDir(), Questions: loadSet(t), Classes: []string{"web"},
		Candidates: []provider.Candidate{f}, Getenv: noEnv,
	})
	if !errors.Is(err, context.Canceled) {
		t.Errorf("err = %v, want context.Canceled", err)
	}
}

func TestNewRunID_Unique(t *testing.T) {
	now := time.Date(2026, 10, 9, 12, 0, 0, 0, time.UTC)
	a, b := NewRunID(now), NewRunID(now)
	if a == b || !strings.HasPrefix(a, "20261009T120000Z-") {
		t.Errorf("ids %q %q", a, b)
	}
}

func TestRun_EligibilityFilterExcludesWithReason(t *testing.T) {
	cfg := provider.Config{
		HTTP: &http.Client{Transport: provider.ReplayTransport{Dir: fixturesDir}},
		Getenv: func(k string) string {
			if strings.HasSuffix(k, "_URL") {
				return "http://replay.invalid"
			}
			return "test-key"
		},
		CaptureDir: capturesDir,
	}
	out := t.TempDir()
	man, err := Run(context.Background(), Options{
		OutDir: out, Questions: loadSet(t), Classes: []string{question.ClassWeb},
		Candidates: provider.All(cfg), Getenv: cfg.Getenv, Replay: true, Eligible: provider.Eligible,
	})
	if err != nil {
		t.Fatal(err)
	}
	dir := filepath.Join(out, man.RunID)
	res, _ := record.ReadAll[record.Result](filepath.Join(dir, ResultsFile))
	ex, _ := record.ReadAll[record.Exclusion](filepath.Join(dir, ExclusionsFile))
	for _, r := range res {
		switch r.Candidate {
		case "tavily", "exa", "brave", "perplexity-sonar", "serper", "jina-reader", "semantic-scholar":
			t.Errorf("ineligible candidate %s produced a result", r.Candidate)
		}
	}
	reasons := map[string]string{}
	for _, e := range ex {
		reasons[e.Candidate] = e.Reason
	}
	if reasons["tavily"] != provider.ReasonPaid || reasons["jina-reader"] != provider.ReasonPaid {
		t.Errorf("paid reasons = %q %q", reasons["tavily"], reasons["jina-reader"])
	}
	got := map[string]int{}
	for _, r := range res {
		got[r.Candidate]++
	}
	for _, c := range []string{"searxng", "firecrawl", "crawl4ai", "local-extract"} {
		if got[c] == 0 {
			t.Errorf("eligible candidate %s has no results", c)
		}
	}
}
