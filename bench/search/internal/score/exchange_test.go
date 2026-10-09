package score

import (
	"bytes"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

func exchangeRun(t *testing.T) string {
	t.Helper()
	return writeRun(t, []record.Result{
		{
			RunID: "r1", Candidate: "a", Class: "web", QuestionID: "web-01", Status: record.StatusOK,
			Items: []record.Item{{URL: "https://a.example/ok", Title: "t", Snippet: "s"}}, Answer: "native",
		},
		{
			RunID: "r1", Candidate: "b", Class: "web", QuestionID: "web-01", Status: record.StatusOK,
			Items: []record.Item{{URL: "https://b.example/x"}}, ReferenceOnly: true,
		},
		{RunID: "r1", Candidate: "c", Class: "web", QuestionID: "web-01", Status: record.StatusOK, Items: []record.Item{}},
		{RunID: "r1", Candidate: "d", Class: "web", QuestionID: "web-01", Status: record.StatusError, Error: "boom"},
	})
}

func verdict(id string) Verdict {
	return Verdict{
		Schema: SchemaVerdict, ItemID: id, Answer: "Go 1.21 [1]", Accuracy: 2, Freshness: 3, Rationale: "close",
		SynthesisModel: "m-synth", JudgeModel: "m-judge", PromptsSHA256: PromptsSHA256(),
	}
}

func writeVerdicts(t *testing.T, run, name string, vs ...Verdict) {
	t.Helper()
	dir := filepath.Join(run, JudgingDir, VerdictsDir)
	if err := os.MkdirAll(dir, 0o750); err != nil {
		t.Fatal(err)
	}
	w, err := record.NewWriter(filepath.Join(dir, name))
	if err != nil {
		t.Fatal(err)
	}
	for _, v := range vs {
		if err := w.Write(v); err != nil {
			t.Fatal(err)
		}
	}
	_ = w.Close()
}

func TestExport_BatchesPromptsAndManifest(t *testing.T) {
	run := exchangeRun(t)
	man, err := Export(run, []question.Question{q1}, 1)
	if err != nil {
		t.Fatal(err)
	}
	if man.Items != 2 || man.NoResults != 1 || len(man.Batches) != 2 || man.RunID != "r1" || man.PromptsSHA256 != PromptsSHA256() {
		t.Fatalf("manifest = %+v", man)
	}
	items, err := record.ReadAll[JudgeItem](filepath.Join(run, JudgingDir, "batches", "batch-001.jsonl"))
	if err != nil || len(items) != 1 {
		t.Fatalf("batch-001 = %+v, %v", items, err)
	}
	it := items[0]
	if it.ItemID != "a/web-01" || it.ReferenceAnswer != "Go 1.21" || it.Question == "" || it.AsOf != "2026-10-09" ||
		len(it.ToolItems) != 1 || it.ToolAnswer != "native" || it.Schema != SchemaJudgeItem {
		t.Errorf("item = %+v", it)
	}
	for _, f := range []string{"synthesis-prompt.md", "judge-rubric.md", "verdict-format.md", ExportFile} {
		if _, err := os.Stat(filepath.Join(run, JudgingDir, f)); err != nil {
			t.Errorf("%s missing: %v", f, err)
		}
	}
	rubric, _ := os.ReadFile(filepath.Join(run, JudgingDir, "judge-rubric.md"))
	if !strings.Contains(string(rubric), "accuracy") || !strings.Contains(string(rubric), "as_of") {
		t.Errorf("rubric file lacks the rubric: %s", rubric)
	}
}

func TestExport_RejectsBadInput(t *testing.T) {
	run := exchangeRun(t)
	if _, err := Export(run, []question.Question{q1}, 0); err == nil {
		t.Error("want error for batch size 0")
	}
	if _, err := Export(run, nil, 5); err == nil {
		t.Error("want error for results referring to unknown questions")
	}
}

func TestImport_ScoresAndIdempotent(t *testing.T) {
	run := exchangeRun(t)
	writeVerdicts(t, run, "b1.jsonl", verdict("a/web-01"))
	writeVerdicts(t, run, "b2.jsonl", verdict("b/web-01"))
	scores, err := Import(ImportOptions{RunDir: run})
	if err != nil {
		t.Fatal(err)
	}
	if len(scores) != 3 {
		t.Fatalf("scores = %d, want 3 (two judged, one no-results; error result skipped)", len(scores))
	}
	byID := map[string]Score{}
	for _, s := range scores {
		byID[s.ID()] = s
	}
	if a := byID["a/web-01"]; a.Status != StatusScored || a.Accuracy != 2 || a.Freshness != 3 || a.SynthesisModel != "m-synth" || a.JudgeModel != "m-judge" {
		t.Errorf("a = %+v", a)
	}
	if b := byID["b/web-01"]; !b.ReferenceOnly {
		t.Errorf("b = %+v", b)
	}
	if c := byID["c/web-01"]; c.Status != StatusNoResults || c.Accuracy != 0 {
		t.Errorf("c = %+v", c)
	}
	first, _ := os.ReadFile(filepath.Join(run, ScoresFile))
	if _, err := Import(ImportOptions{RunDir: run}); err != nil {
		t.Fatal(err)
	}
	second, _ := os.ReadFile(filepath.Join(run, ScoresFile))
	if !bytes.Equal(first, second) {
		t.Error("re-import changed scores.jsonl")
	}
}

func TestImport_RejectsInvalidVerdicts(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(v *Verdict)
		want   string
	}{
		{"unknown item", func(v *Verdict) { v.ItemID = "zzz/web-01" }, "unknown item"},
		{"error-status item", func(v *Verdict) { v.ItemID = "d/web-01" }, "unknown item"},
		{"no-results item", func(v *Verdict) { v.ItemID = "c/web-01" }, "unknown item"},
		{"accuracy range", func(v *Verdict) { v.Accuracy = 4 }, "outside 0-3"},
		{"freshness range", func(v *Verdict) { v.Freshness = -1 }, "outside 0-3"},
		{"empty rationale", func(v *Verdict) { v.Rationale = " " }, "empty rationale"},
		{"empty answer", func(v *Verdict) { v.Answer = "" }, "empty synthesized answer"},
		{"schema", func(v *Verdict) { v.Schema = "other" }, "schema"},
		{"models", func(v *Verdict) { v.JudgeModel = "" }, "required"},
		{"prompts hash", func(v *Verdict) { v.PromptsSHA256 = "deadbeef" }, "different prompts"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			run := exchangeRun(t)
			v := verdict("a/web-01")
			tc.mutate(&v)
			writeVerdicts(t, run, "v.jsonl", v)
			_, err := Import(ImportOptions{RunDir: run, Partial: true})
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("err = %v, want %q", err, tc.want)
			}
		})
	}
}

func TestImport_DuplicatesAndModels(t *testing.T) {
	run := exchangeRun(t)
	writeVerdicts(t, run, "v1.jsonl", verdict("a/web-01"), verdict("b/web-01"))
	writeVerdicts(t, run, "v2.jsonl", verdict("a/web-01"))
	if _, err := Import(ImportOptions{RunDir: run}); err != nil {
		t.Fatalf("identical duplicate must be accepted: %v", err)
	}
	conflict := verdict("a/web-01")
	conflict.Accuracy = 0
	writeVerdicts(t, run, "v3.jsonl", conflict)
	if _, err := Import(ImportOptions{RunDir: run}); err == nil || !strings.Contains(err.Error(), "conflicting") {
		t.Fatalf("err = %v, want conflicting verdicts", err)
	}
	run = exchangeRun(t)
	other := verdict("b/web-01")
	other.JudgeModel = "another"
	writeVerdicts(t, run, "v.jsonl", verdict("a/web-01"), other)
	if _, err := Import(ImportOptions{RunDir: run}); err == nil || !strings.Contains(err.Error(), "one model pair") {
		t.Fatalf("err = %v, want one model pair", err)
	}
}

func TestImport_MissingVerdicts(t *testing.T) {
	run := exchangeRun(t)
	writeVerdicts(t, run, "v.jsonl", verdict("a/web-01"))
	if _, err := Import(ImportOptions{RunDir: run}); err == nil || !strings.Contains(err.Error(), "no verdict") {
		t.Fatalf("err = %v, want missing verdict error", err)
	}
	scores, err := Import(ImportOptions{RunDir: run, Partial: true})
	if err != nil || len(scores) != 2 {
		t.Fatalf("partial import = %d scores, %v", len(scores), err)
	}
}

func TestImport_MergesCitations(t *testing.T) {
	run := exchangeRun(t)
	writeVerdicts(t, run, "v.jsonl", verdict("a/web-01"), verdict("b/web-01"))
	if _, err := Import(ImportOptions{RunDir: run, RequireCitations: true}); err == nil {
		t.Fatal("want error when citations.jsonl is required but absent")
	}
	n, err := CheckRun(t.Context(), fakeFetcher{"https://a.example/ok": "Go 1.21 min max"}, run, []question.Question{q1})
	if err != nil || n != 2 {
		t.Fatalf("CheckRun = %d, %v", n, err)
	}
	scores, err := Import(ImportOptions{RunDir: run, RequireCitations: true})
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range scores {
		switch s.Candidate {
		case "a":
			if s.CitationCorrectness != 1 || len(s.Citations) != 1 {
				t.Errorf("a citations = %+v", s)
			}
		case "b":
			if s.CitationCorrectness != 0 || s.Citations[0].Fetched {
				t.Errorf("b citations = %+v", s)
			}
		}
	}
}

func TestVerdictFormatFileMatchesSchema(t *testing.T) {
	run := exchangeRun(t)
	if _, err := Export(run, []question.Question{q1}, 5); err != nil {
		t.Fatal(err)
	}
	b, _ := os.ReadFile(filepath.Join(run, JudgingDir, "verdict-format.md"))
	start := strings.Index(string(b), "{\"schema\"")
	end := strings.Index(string(b)[start:], "}\n") + start + 1
	var v Verdict
	if err := json.Unmarshal([]byte(strings.ReplaceAll(string(b)[start:end], "<item_id>", "x")), &v); err != nil {
		t.Fatalf("example in verdict-format.md is not valid JSON: %v", err)
	}
	if v.Schema != SchemaVerdict || v.PromptsSHA256 != PromptsSHA256() {
		t.Errorf("example verdict = %+v", v)
	}
}
