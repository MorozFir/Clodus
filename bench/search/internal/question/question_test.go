package question

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const realSetDir = "../../../../memory-bank/intents/researcher-agent/research/benchmark/questions"

func TestRealSet_CountsAndRequiredFields(t *testing.T) {
	qs, err := Load(realSetDir)
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if err := Validate(qs); err != nil {
		t.Fatalf("Validate: %v", err)
	}
	for _, c := range Classes {
		if n := len(ByClass(qs, c)); n < MinPerClass {
			t.Errorf("class %s: %d questions, want at least %d", c, n, MinPerClass)
		}
	}
	if len(qs) < 4*MinPerClass {
		t.Errorf("total %d, want at least %d", len(qs), 4*MinPerClass)
	}
}

func TestRealSet_RepoHintFormat(t *testing.T) {
	qs, err := Load(realSetDir)
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	for _, q := range qs {
		if q.Repo != "" && strings.Count(q.Repo, "/") != 1 {
			t.Errorf("%s: repo %q is not owner/name", q.ID, q.Repo)
		}
	}
}

func writeSet(t *testing.T, content string) string {
	t.Helper()
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "web.yaml"), []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	return dir
}

func TestLoad_RejectsUnknownField(t *testing.T) {
	dir := writeSet(t, "class: web\nquestions:\n  - id: web-01\n    bogus: 1\n")
	if _, err := Load(dir); err == nil {
		t.Fatal("want error for unknown field")
	}
}

func TestLoad_RejectsClassMismatch(t *testing.T) {
	dir := writeSet(t, "class: web\nquestions:\n  - id: web-01\n    class: docs\n")
	if _, err := Load(dir); err == nil {
		t.Fatal("want error for class mismatch")
	}
}

func TestLoad_EmptyDirectory(t *testing.T) {
	if _, err := Load(t.TempDir()); err == nil {
		t.Fatal("want error for a directory without files")
	}
}

func TestValidate_Violations(t *testing.T) {
	good := Question{
		ID: "web-01", Class: ClassWeb, Kind: KindVersion, Question: "q", ReferenceAnswer: "a",
		EvidenceTerms: []string{"t"}, ReferenceSources: []Source{{URL: "https://example.org"}}, AsOf: "2026-10-09",
	}
	tests := []struct {
		name   string
		mutate func(q *Question)
		want   string
	}{
		{"empty answer", func(q *Question) { q.ReferenceAnswer = " " }, "empty reference_answer"},
		{"no sources", func(q *Question) { q.ReferenceSources = nil }, "no reference_sources"},
		{"http source", func(q *Question) { q.ReferenceSources = []Source{{URL: "http://x.org"}} }, "not an https URL"},
		{"bad date", func(q *Question) { q.AsOf = "yesterday" }, "as_of"},
		{"unknown kind", func(q *Question) { q.Kind = "other" }, "unknown kind"},
		{"no terms", func(q *Question) { q.EvidenceTerms = nil }, "no evidence_terms"},
		{"id prefix", func(q *Question) { q.ID = "docs-01" }, "id must start with"},
		{"empty verified_by", func(q *Question) { s := " "; q.VerifiedBy = &s }, "verified_by"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			q := good
			tc.mutate(&q)
			err := Validate([]Question{q})
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("error %v does not contain %q", err, tc.want)
			}
		})
	}
}

func TestValidate_DuplicateIDAndCoverage(t *testing.T) {
	q := Question{
		ID: "web-01", Class: ClassWeb, Kind: KindVersion, Question: "q", ReferenceAnswer: "a",
		EvidenceTerms: []string{"t"}, ReferenceSources: []Source{{URL: "https://example.org"}}, AsOf: "2026-10-09",
	}
	err := Validate([]Question{q, q})
	if err == nil {
		t.Fatal("want error")
	}
	for _, want := range []string{"duplicate id", "has 2 questions", "has no recent question", "class docs has 0"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("error does not contain %q: %v", want, err)
		}
	}
}

func TestRealSet_AllVerified(t *testing.T) {
	qs, err := Load(realSetDir)
	if err != nil {
		t.Fatal(err)
	}
	for _, q := range qs {
		if q.VerifiedBy == nil {
			t.Errorf("%s: verified_by is not set", q.ID)
		}
	}
}
