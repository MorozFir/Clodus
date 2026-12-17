package record

import (
	"os"
	"path/filepath"
	"testing"
)

func TestWriterAndReadAll_RoundTrip(t *testing.T) {
	path := filepath.Join(t.TempDir(), "r.jsonl")
	w, err := NewWriter(path)
	if err != nil {
		t.Fatal(err)
	}
	in := []Result{{Schema: SchemaResult, Candidate: "a", Items: []Item{{URL: "u"}}}, {Schema: SchemaResult, Candidate: "b", Items: []Item{}}}
	for _, r := range in {
		if err := w.Write(r); err != nil {
			t.Fatal(err)
		}
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	out, err := ReadAll[Result](path)
	if err != nil || len(out) != 2 || out[0].Candidate != "a" || out[0].Items[0].URL != "u" {
		t.Fatalf("ReadAll = %+v, %v", out, err)
	}
}

func TestReadAll_ReportsBadLine(t *testing.T) {
	path := filepath.Join(t.TempDir(), "bad.jsonl")
	if err := os.WriteFile(path, []byte("{\"candidate\":\"a\"}\n\nnot json\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := ReadAll[Result](path); err == nil {
		t.Fatal("want error for an invalid line")
	}
}

func TestReadAll_MissingFile(t *testing.T) {
	if _, err := ReadAll[Result](filepath.Join(t.TempDir(), "none")); err == nil {
		t.Fatal("want error for a missing file")
	}
}
