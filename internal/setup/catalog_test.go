package setup

import (
	"bytes"
	"sort"
	"strconv"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
)

// EN: hOrderTable is the provider order per class of the decision report (section 9, "Provider order table").
// RU: hOrderTable - порядок провайдеров по классам из отчета о выборе (раздел 9, "Provider order table").
var hOrderTable = map[provider.Class][]string{
	provider.ClassWeb:   {"searxng"},
	provider.ClassDocs:  {"deepwiki", "context7", "searxng"},
	provider.ClassCode:  {"deepwiki", "github-search"},
	provider.ClassPaper: {"arxiv", "searxng"},
}

// EN: hBenchmarks are the figures of section 3 of the decision report that the catalog lines must carry: accuracy in
// EN: points and coverage per class.
// RU: hBenchmarks - цифры раздела 3 отчета о выборе, которые должны быть в строках каталога: точность в пунктах и
// RU: покрытие по классам.
var hBenchmarks = map[string][]string{
	"arxiv":         {"33.3", "10/10"},
	"deepwiki":      {"91.7", "8/10", "55.6", "9/9"},
	"context7":      {"57.1", "7/10"},
	"github-search": {"3.7", "9/9"},
	"searxng":       {"66.7", "60.0", "13.3", "10/10"},
}

func hCatalogByID(t *testing.T) map[string]Entry {
	t.Helper()
	out := map[string]Entry{}
	for _, e := range Catalog() {
		out[e.ID] = e
	}
	return out
}

func TestCatalog_ListsEveryFirstReleaseProviderAndService(t *testing.T) {
	entries := Catalog()

	var ids []string
	for _, e := range entries {
		ids = append(ids, e.ID)
	}
	require.Equal(t, []string{"arxiv", "deepwiki", "context7", "github-search", "searxng"}, ids)
	byID := hCatalogByID(t)
	for _, id := range []string{"arxiv", "deepwiki", "context7", "github-search"} {
		assert.Equal(t, "provider", byID[id].Kind, id)
	}
	assert.Equal(t, "service", byID["searxng"].Kind)
	assert.Equal(t, "keyless", byID["arxiv"].Credential)
	assert.Equal(t, "keyless", byID["deepwiki"].Credential)
	assert.Equal(t, "free-key", byID["context7"].Credential)
	assert.Equal(t, "optional-token", byID["github-search"].Credential)
	assert.Equal(t, "context7-api-key", byID["context7"].CredentialName)
	assert.Equal(t, "github-token", byID["github-search"].CredentialName)
	assert.Empty(t, byID["arxiv"].CredentialName)
	assert.Empty(t, byID["deepwiki"].CredentialName)
	for id, classes := range map[string][]provider.Class{
		"arxiv":         {provider.ClassPaper},
		"deepwiki":      {provider.ClassDocs, provider.ClassCode},
		"context7":      {provider.ClassDocs},
		"github-search": {provider.ClassCode},
		"searxng":       {provider.ClassWeb, provider.ClassDocs, provider.ClassPaper},
	} {
		assert.ElementsMatch(t, classes, byID[id].Classes, id)
	}
}

func TestCatalog_ClassesMatchTheOrderTableOfTheDecisionReport(t *testing.T) {
	fromTable := map[string][]string{}
	for class, ids := range hOrderTable {
		for _, id := range ids {
			fromTable[id] = append(fromTable[id], string(class))
		}
	}
	byID := hCatalogByID(t)
	require.NotEmpty(t, byID)

	for id, want := range fromTable {
		var got []string
		for _, c := range byID[id].Classes {
			got = append(got, string(c))
		}
		sort.Strings(want)
		sort.Strings(got)
		assert.Equal(t, want, got, id)
	}
}

func TestCatalog_ExcludesPaidAndExcludedProviders(t *testing.T) {
	entries := Catalog()

	require.NotEmpty(t, entries)
	for _, e := range entries {
		for _, banned := range []string{"semantic-scholar", "crawl4ai", "firecrawl", "openalex", "crossref", "tavily", "exa", "brave", "perplexity", "serper", "jina"} {
			assert.NotEqual(t, banned, e.ID)
		}
	}
}

func TestCatalog_LimitsComeFromRatelimitDefaults(t *testing.T) {
	byID := hCatalogByID(t)
	require.NotEmpty(t, byID)

	for id, l := range ratelimit.DefaultLimits() {
		got := byID[id].Limit
		require.NotEmpty(t, got, id)
		assert.True(t, hContainsNumber(got, strconv.Itoa(l.Rate)), "%s: %q must show the rate %d", id, got, l.Rate)
		assert.True(t, hContainsNumber(got, strconv.Itoa(int(l.Interval.Seconds()))), "%s: %q must show the interval %v", id, got, l.Interval)
		if l.Quota > 0 {
			assert.True(t, hContainsNumber(got, strconv.Itoa(l.Quota)), "%s: %q must show the quota %d", id, got, l.Quota)
		}
	}
}

func TestCatalog_BenchmarkSummaryHoldsTheFiguresOfTheReport(t *testing.T) {
	byID := hCatalogByID(t)
	require.NotEmpty(t, byID)

	for id, figures := range hBenchmarks {
		for _, figure := range figures {
			assert.Contains(t, byID[id].Benchmark, figure, id)
		}
	}
}

func TestRenderCatalog_ShowsClassCredentialLimitAndBenchmark(t *testing.T) {
	var buf bytes.Buffer

	require.NoError(t, RenderCatalog(&buf))

	lines := strings.Split(buf.String(), "\n")
	entries := Catalog()
	require.Len(t, entries, 5)
	for _, e := range entries {
		var own []string
		for _, l := range lines {
			if strings.HasPrefix(strings.TrimSpace(l), e.ID) {
				own = append(own, l)
			}
		}
		require.Len(t, own, 1, "one line starts with %s", e.ID)
		line := own[0]
		for _, c := range e.Classes {
			assert.Contains(t, line, string(c), e.ID)
		}
		assert.Contains(t, line, e.Credential, e.ID)
		assert.Contains(t, line, e.Limit, e.ID)
		assert.Contains(t, line, e.Benchmark, e.ID)
	}
}
