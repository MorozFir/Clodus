package main

import (
	"bytes"
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const realSet = "../../../../memory-bank/intents/researcher-agent/research/benchmark/questions"

func TestValidate_RealSet(t *testing.T) {
	var out bytes.Buffer
	if err := run(context.Background(), []string{"validate", "-questions", realSet}, &out); err != nil {
		t.Fatalf("validate: %v", err)
	}
	for _, c := range []string{"web: ", "docs: ", "code: ", "papers: "} {
		if !strings.Contains(out.String(), c) {
			t.Errorf("output lacks %q: %s", c, out.String())
		}
	}
}

func TestRun_DryRunFromCLI(t *testing.T) {
	for _, k := range []string{
		"TAVILY_API_KEY", "EXA_API_KEY", "BRAVE_API_KEY", "PERPLEXITY_API_KEY", "SERPER_API_KEY",
		"JINA_API_KEY", "FIRECRAWL_URL", "CRAWL4AI_URL", "SEARXNG_URL", "GITHUB_TOKEN",
	} {
		t.Setenv(k, "")
	}
	dir := t.TempDir()
	var out bytes.Buffer
	err := run(context.Background(), []string{
		"run", "-questions", realSet, "-out", dir, "-fixtures", "../../testdata/fixtures",
		"-captures", "../../testdata/captures", "-classes", "web,papers",
	}, &out)
	if err != nil {
		t.Fatalf("run: %v", err)
	}
	runs, _ := filepath.Glob(filepath.Join(dir, "*", "manifest.json"))
	if len(runs) != 1 {
		t.Fatalf("manifests = %v", runs)
	}
	ex, err := os.ReadFile(filepath.Join(filepath.Dir(runs[0]), "exclusions.jsonl"))
	if err != nil || !strings.Contains(string(ex), `"candidate":"tavily"`) || !strings.Contains(string(ex), "out-of-scope-paid") ||
		!strings.Contains(string(ex), "excluded-by-developer") || !strings.Contains(string(ex), "missing credentials: CRAWL4AI_URL") {
		t.Errorf("exclusions lack the scope and credential records: %v", err)
	}
}

func TestRun_UnknownCommandAndFlags(t *testing.T) {
	ctx := context.Background()
	for _, args := range [][]string{nil, {"nope"}, {"run", "-questions", realSet, "-candidates", "bogus"}, {"run", "-questions", realSet, "-classes", "x"}} {
		if err := run(ctx, args, &bytes.Buffer{}); err == nil {
			t.Errorf("run(%v) = nil, want error", args)
		}
	}
}
