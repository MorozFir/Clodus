package score

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/MorozFir/clodus/bench/search/internal/harness"
	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

type fakeModel struct {
	synthCalls, judgeCalls int
	judgeReply             string
	err                    error
	lastSynthUser          string
}

func (f *fakeModel) Complete(_ context.Context, system, user string) (Completion, error) {
	if f.err != nil {
		return Completion{}, f.err
	}
	if system == SynthesisSystem {
		f.synthCalls++
		f.lastSynthUser = user
		return Completion{Text: "Go 1.21 [1]", PromptTokens: 10, CompletionTokens: 5}, nil
	}
	f.judgeCalls++
	return Completion{Text: f.judgeReply, PromptTokens: 20, CompletionTokens: 7}, nil
}

type fakeFetcher map[string]string

func (f fakeFetcher) Fetch(_ context.Context, url string) (string, error) {
	if body, ok := f[url]; ok {
		return body, nil
	}
	return "", errors.New("status 404")
}

var q1 = question.Question{
	ID: "web-01", Class: "web", Question: "Which Go release added min and max?", ReferenceAnswer: "Go 1.21",
	EvidenceTerms: []string{"1.21", "min", "max"}, AsOf: "2026-10-09",
}

func TestParseJudgement(t *testing.T) {
	tests := []struct {
		name, in string
		wantErr  bool
		acc      int
	}{
		{"plain", `{"accuracy":3,"freshness":2,"rationale":"ok"}`, false, 3},
		{"fenced", "```json\n{\"accuracy\":1,\"freshness\":0,\"rationale\":\"x\"}\n```", false, 1},
		{"out of range", `{"accuracy":4,"freshness":0,"rationale":"x"}`, true, 0},
		{"negative", `{"accuracy":0,"freshness":-1,"rationale":"x"}`, true, 0},
		{"no json", "I cannot grade this", true, 0},
		{"broken json", `{"accuracy":`, true, 0},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			j, err := ParseJudgement(tc.in)
			if (err != nil) != tc.wantErr || (err == nil && j.Accuracy != tc.acc) {
				t.Fatalf("ParseJudgement = %+v, %v", j, err)
			}
		})
	}
}

func TestCheckCitations(t *testing.T) {
	f := fakeFetcher{
		"https://a.example/ok":    "<html><script>var x='min'</script><body>Go 1.21 adds <b>min</b> and max.</body></html>",
		"https://a.example/part":  "<p>Go 1.21 only</p>",
		"https://a.example/other": "<p>nothing relevant</p>",
	}
	res := record.Result{Items: []record.Item{
		{URL: "https://a.example/ok", Snippet: "Go 1.21 adds min and max."},
		{URL: "https://a.example/part"},
		{URL: "https://a.example/other"},
		{URL: "https://a.example/missing"},
		{URL: "https://a.example/ok"},
		{URL: ""},
	}}
	cs := CheckCitations(context.Background(), f, q1, res)
	if len(cs) != 4 {
		t.Fatalf("checked %d urls, want 4 (duplicates and empty skipped)", len(cs))
	}
	want := []bool{true, false, false, false}
	for i, c := range cs {
		if c.Supports != want[i] {
			t.Errorf("%s supports=%v ratio=%.2f, want %v", c.URL, c.Supports, c.TermsRatio, want[i])
		}
	}
	if !cs[0].SnippetFound || cs[3].Fetched || cs[3].Error == "" {
		t.Errorf("diagnostics wrong: %+v / %+v", cs[0], cs[3])
	}
	if got := Correctness(cs); got != 0.25 {
		t.Errorf("Correctness = %v, want 0.25", got)
	}
}

func TestCheckCitations_LimitsToMaxCitations(t *testing.T) {
	f := fakeFetcher{}
	var items []record.Item
	for i := range 9 {
		u := fmt.Sprintf("https://a.example/%d", i)
		f[u] = "1.21 min max"
		items = append(items, record.Item{URL: u})
	}
	if n := len(CheckCitations(context.Background(), f, q1, record.Result{Items: items})); n != MaxCitations {
		t.Errorf("checked %d, want %d", n, MaxCitations)
	}
}

func TestCorrectness_NoURLs(t *testing.T) {
	if Correctness(nil) != 0 {
		t.Error("Correctness(nil) != 0")
	}
}

func writeRun(t *testing.T, results []record.Result) string {
	t.Helper()
	dir := t.TempDir()
	w, err := record.NewWriter(filepath.Join(dir, harness.ResultsFile))
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range results {
		if err := w.Write(r); err != nil {
			t.Fatal(err)
		}
	}
	_ = w.Close()
	e, _ := record.NewWriter(filepath.Join(dir, harness.ExclusionsFile))
	_ = e.Write(record.Exclusion{Candidate: "tavily", Class: "web", Reason: "missing credentials: TAVILY_API_KEY"})
	_ = e.Close()
	return dir
}

func TestRun_ScoresAndSkips(t *testing.T) {
	results := []record.Result{
		{
			RunID: "r", Candidate: "a", Class: "web", QuestionID: "web-01", Status: record.StatusOK,
			Items: []record.Item{{URL: "https://a.example/ok", Title: "t", Snippet: "s"}}, Answer: "native",
		},
		{RunID: "r", Candidate: "b", Class: "web", QuestionID: "web-01", Status: record.StatusOK, Items: []record.Item{}},
		{RunID: "r", Candidate: "c", Class: "web", QuestionID: "web-01", Status: record.StatusError, Error: "boom"},
		{RunID: "r", Candidate: "d", Class: "web", QuestionID: "unknown", Status: record.StatusOK},
	}
	dir := writeRun(t, results)
	m := &fakeModel{judgeReply: `{"accuracy":2,"freshness":3,"rationale":"close"}`}
	scores, err := Run(context.Background(), Options{
		RunDir: dir, Questions: []question.Question{q1}, Model: m, Workers: 2,
		Fetcher: fakeFetcher{"https://a.example/ok": "Go 1.21 min max"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(scores) != 2 {
		t.Fatalf("scores = %d, want 2 (error and unknown question skipped)", len(scores))
	}
	a, b := scores[0], scores[1]
	if a.Status != StatusScored || a.Accuracy != 2 || a.Freshness != 3 || a.CitationCorrectness != 1 || a.PromptTokens != 30 {
		t.Errorf("scored = %+v", a)
	}
	if b.Status != StatusNoResults || b.Accuracy != 0 {
		t.Errorf("no-results = %+v", b)
	}
	if m.synthCalls != 1 || m.judgeCalls != 1 {
		t.Errorf("model calls synth=%d judge=%d, want 1 each (no model call without results)", m.synthCalls, m.judgeCalls)
	}
	if !strings.Contains(m.lastSynthUser, "Summary provided by the search tool:\nnative") {
		t.Errorf("tool summary missing from synthesis input: %q", m.lastSynthUser)
	}
	if _, err := os.Stat(filepath.Join(dir, ScoresFile)); err != nil {
		t.Error("scores file not written")
	}
}

func TestRun_ModelFailureIsRecorded(t *testing.T) {
	dir := writeRun(t, []record.Result{{
		RunID: "r", Candidate: "a", Class: "web", QuestionID: "web-01",
		Status: record.StatusOK, Items: []record.Item{{URL: "https://a.example/ok"}},
	}})
	m := &fakeModel{err: errors.New("model down")}
	scores, err := Run(context.Background(), Options{RunDir: dir, Questions: []question.Question{q1}, Model: m, Fetcher: fakeFetcher{}})
	if err != nil {
		t.Fatal(err)
	}
	if len(scores) != 1 || scores[0].Status != StatusError || !strings.Contains(scores[0].Error, "model down") {
		t.Errorf("scores = %+v", scores)
	}
}

func makeScores(perClass map[string]int) []Score {
	var out []Score
	for class, n := range perClass {
		for i := range n {
			out = append(out, Score{
				Candidate: "c", Class: class, QuestionID: fmt.Sprintf("%s-%02d", class, i),
				Status: StatusScored, Accuracy: i % 4, Answer: "ans", Rationale: "r",
			})
		}
	}
	return out
}

func TestSample_AtLeastTwentyPercentPerClass(t *testing.T) {
	scores := makeScores(map[string]int{"web": 10, "docs": 9, "code": 3, "papers": 1})
	scores = append(scores, Score{Candidate: "c", Class: "web", QuestionID: "web-x", Status: StatusNoResults})
	sample, err := Sample(scores, MinSampleFraction, "seed")
	if err != nil {
		t.Fatal(err)
	}
	got := map[string]int{}
	for _, s := range sample {
		got[s.Class]++
		if s.Status != StatusScored {
			t.Errorf("unjudged score sampled: %+v", s)
		}
	}
	want := map[string]int{"web": 2, "docs": 2, "code": 1, "papers": 1}
	for c, n := range want {
		if got[c] != n {
			t.Errorf("class %s sampled %d, want %d", c, got[c], n)
		}
	}
	again, _ := Sample(scores, MinSampleFraction, "seed")
	for i := range sample {
		if sample[i].ID() != again[i].ID() {
			t.Fatal("sampling is not deterministic")
		}
	}
	other, _ := Sample(scores, MinSampleFraction, "another")
	same := true
	for i := range sample {
		same = same && sample[i].ID() == other[i].ID()
	}
	if same {
		t.Error("different seeds produced the same sample")
	}
}

func TestSample_RejectsSmallFraction(t *testing.T) {
	if _, err := Sample(nil, 0.1, "s"); err == nil {
		t.Fatal("want error for fraction below 20 percent")
	}
	if _, err := Sample(nil, 1.5, "s"); err == nil {
		t.Fatal("want error for fraction above 1")
	}
}

func TestSheetAndAgreement(t *testing.T) {
	scores := makeScores(map[string]int{"web": 5})
	qs := []question.Question{q1}
	path := filepath.Join(t.TempDir(), SheetFile)
	if err := WriteSheet(path, scores, qs); err != nil {
		t.Fatal(err)
	}
	ag, err := ComputeAgreement(path)
	if err != nil {
		t.Fatal(err)
	}
	if all := find(ag, "all"); all.Sampled != 5 || all.Reviewed != 0 || all.Meets {
		t.Errorf("unreviewed sheet: %+v", all)
	}

	raw, _ := os.ReadFile(path)
	lines := strings.Split(strings.TrimSpace(string(raw)), "\n")
	// EN: judge scores are 0,1,2,3,0; humans agree on four rows and differ by one on the last.
	// RU: оценки судьи 0,1,2,3,0; человек согласен в четырёх строках и расходится на единицу в последней.
	human := []string{"0", "1", "2", "3", "1"}
	for i := range human {
		lines[i+1] = strings.TrimSuffix(lines[i+1], ",,") + "," + human[i] + ","
	}
	if err := os.WriteFile(path, []byte(strings.Join(lines, "\n")+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	ag, err = ComputeAgreement(path)
	if err != nil {
		t.Fatal(err)
	}
	all := find(ag, "all")
	if all.Reviewed != 5 || all.Exact != 4 || all.WithinOne != 5 || all.ExactRate != 0.8 || !all.Meets {
		t.Errorf("agreement = %+v", all)
	}
}

func find(ag []Agreement, class string) Agreement {
	for _, a := range ag {
		if a.Class == class {
			return a
		}
	}
	return Agreement{}
}

func TestAgreement_BelowThreshold(t *testing.T) {
	scores := makeScores(map[string]int{"web": 2})
	path := filepath.Join(t.TempDir(), SheetFile)
	if err := WriteSheet(path, scores, []question.Question{q1}); err != nil {
		t.Fatal(err)
	}
	raw, _ := os.ReadFile(path)
	lines := strings.Split(strings.TrimSpace(string(raw)), "\n")
	lines[1] = strings.TrimSuffix(lines[1], ",,") + ",3,"
	lines[2] = strings.TrimSuffix(lines[2], ",,") + ",1,"
	_ = os.WriteFile(path, []byte(strings.Join(lines, "\n")+"\n"), 0o600)
	ag, err := ComputeAgreement(path)
	if err != nil {
		t.Fatal(err)
	}
	if all := find(ag, "all"); all.Meets || all.ExactRate != 0.5 {
		t.Errorf("agreement = %+v, want below threshold", all)
	}
}

func TestAgreement_RejectsBadHumanScore(t *testing.T) {
	path := filepath.Join(t.TempDir(), SheetFile)
	if err := WriteSheet(path, makeScores(map[string]int{"web": 1}), []question.Question{q1}); err != nil {
		t.Fatal(err)
	}
	raw, _ := os.ReadFile(path)
	lines := strings.Split(strings.TrimSpace(string(raw)), "\n")
	lines[1] = strings.TrimSuffix(lines[1], ",,") + ",7,"
	_ = os.WriteFile(path, []byte(strings.Join(lines, "\n")+"\n"), 0o600)
	if _, err := ComputeAgreement(path); err == nil {
		t.Fatal("want error for human score outside 0-3")
	}
}

func TestPercentile95(t *testing.T) {
	var v []int64
	for i := int64(1); i <= 100; i++ {
		v = append(v, i)
	}
	if got := Percentile95(v); got != 95 {
		t.Errorf("p95 of 1..100 = %d, want 95", got)
	}
	if got := Percentile95([]int64{7}); got != 7 {
		t.Errorf("p95 of one value = %d", got)
	}
	if Percentile95(nil) != 0 {
		t.Error("p95 of empty != 0")
	}
}

func TestSummarize(t *testing.T) {
	results := []record.Result{
		{Candidate: "a", Class: "web", Status: record.StatusOK, LatencyMS: 100, CostUSD: 0.01},
		{Candidate: "a", Class: "web", Status: record.StatusOK, LatencyMS: 300, CostUSD: 0.01},
		{Candidate: "a", Class: "web", Status: record.StatusError, CostUSD: 0},
		{Candidate: "b", Class: "web", Status: record.StatusOK, LatencyMS: 50, ReferenceOnly: true},
	}
	scores := []Score{
		{Candidate: "a", Class: "web", Status: StatusScored, Accuracy: 3, Freshness: 2, CitationCorrectness: 1},
		{Candidate: "a", Class: "web", Status: StatusScored, Accuracy: 1, Freshness: 0, CitationCorrectness: 0.5},
		{Candidate: "b", Class: "web", Status: StatusNoResults},
		{Candidate: "b", Class: "web", Status: StatusError},
	}
	rows := Summarize(results, scores)
	if len(rows) != 2 {
		t.Fatalf("rows = %d", len(rows))
	}
	a := rows[0]
	if a.Candidate != "a" || a.Queries != 3 || a.Errors != 1 || a.Scored != 2 || a.MeanAccuracy != 2 ||
		a.MeanFreshness != 1 || a.MeanCitation != 0.75 || a.P95LatencyMS != 300 {
		t.Errorf("row a = %+v", a)
	}
	if want := 0.02 / 3; a.CostPerQueryUSD < want-1e-9 || a.CostPerQueryUSD > want+1e-9 {
		t.Errorf("cost per query = %v, want %v", a.CostPerQueryUSD, want)
	}
	if b := rows[1]; !b.ReferenceOnly || b.Scored != 1 || b.MeanAccuracy != 0 {
		t.Errorf("row b = %+v", b)
	}
}

func TestWriteSummary(t *testing.T) {
	dir := writeRun(t, []record.Result{{Candidate: "a", Class: "web", QuestionID: "web-01", Status: record.StatusOK, LatencyMS: 10}})
	w, _ := record.NewWriter(filepath.Join(dir, ScoresFile))
	_ = w.Write(Score{Candidate: "a", Class: "web", QuestionID: "web-01", Status: StatusScored, Accuracy: 3})
	_ = w.Close()
	rows, err := WriteSummary(dir)
	if err != nil || len(rows) != 1 {
		t.Fatalf("WriteSummary = %v, %v", rows, err)
	}
	for _, f := range []string{SummaryJSON, SummaryCSV, SummaryMD} {
		if _, err := os.Stat(filepath.Join(dir, f)); err != nil {
			t.Errorf("%s not written", f)
		}
	}
	md, _ := os.ReadFile(filepath.Join(dir, SummaryMD))
	if !strings.Contains(string(md), "tavily") || !strings.Contains(string(md), "| a |") {
		t.Errorf("summary.md lacks rows or exclusions:\n%s", md)
	}
}

func TestNewChatClient_RequiresConfiguration(t *testing.T) {
	if _, err := NewChatClient(func(string) string { return "" }); !errors.Is(err, ErrNoModel) {
		t.Fatalf("err = %v, want ErrNoModel", err)
	}
	env := map[string]string{"JUDGE_BASE_URL": "http://localhost:1/v1/", "JUDGE_MODEL": "m"}
	c, err := NewChatClient(func(k string) string { return env[k] })
	if err != nil || c.BaseURL != "http://localhost:1/v1" {
		t.Fatalf("NewChatClient = %+v, %v", c, err)
	}
}

func TestPageTextAndNormalize(t *testing.T) {
	got := PageText("<style>a{}</style><p>Go&nbsp;1.21   &lt;min&gt;</p>")
	if !strings.Contains(got, "go") || !strings.Contains(got, "<min>") {
		t.Errorf("PageText = %q", got)
	}
}
