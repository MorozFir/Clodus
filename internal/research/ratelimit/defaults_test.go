package ratelimit_test

import (
	"net/url"
	"sort"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gopkg.in/yaml.v3"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
)

var firstReleaseIDs = []string{"arxiv", "context7", "deepwiki", "github-search"}

func sortedKeys[V any](m map[string]V) []string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	return keys
}

func TestDefaultLimits_PublishedValuesPerProvider(t *testing.T) {
	want := map[string]ratelimit.Limit{
		"arxiv":         {Rate: 1, Interval: 3 * time.Second, MaxWait: 10 * time.Second},
		"github-search": {Rate: 10, Interval: 60 * time.Second, MaxWait: ratelimit.DefaultMaxWait},
		"context7":      {Rate: 60, Interval: 60 * time.Second, MaxWait: ratelimit.DefaultMaxWait, Quota: 32},
		"deepwiki":      {Rate: 60, Interval: 60 * time.Second, MaxWait: ratelimit.DefaultMaxWait},
	}

	got := ratelimit.DefaultLimits()

	assert.Equal(t, firstReleaseIDs, sortedKeys(got), "exactly the free providers of the first release")
	assert.Equal(t, 10*time.Second, ratelimit.DefaultMaxWait)
	for _, id := range firstReleaseIDs {
		assert.Equal(t, want[id], got[id], "limit of %s", id)
	}
}

func TestDefaultLimits_EverySelectedProviderHasASource(t *testing.T) {
	wantSources := map[string]string{
		"arxiv":         "https://info.arxiv.org/help/api/tou.html",
		"github-search": "https://docs.github.com/en/rest/search/search",
		"context7":      "https://context7.com/plans",
		"deepwiki":      "https://docs.devin.ai/work-with-devin/deepwiki-mcp",
	}

	sources := ratelimit.DefaultSources()

	assert.Equal(t, firstReleaseIDs, sortedKeys(sources))
	assert.Equal(t, sortedKeys(ratelimit.DefaultLimits()), sortedKeys(sources), "a source for every default limit")
	for _, id := range firstReleaseIDs {
		assert.Equal(t, wantSources[id], sources[id], "source of %s", id)
		parsed, err := url.Parse(sources[id])
		require.NoError(t, err)
		assert.Equal(t, "https", parsed.Scheme)
		assert.NotEmpty(t, parsed.Host)
	}
}

func TestDefaultSettings_MatchDefaultLimits(t *testing.T) {
	want := map[string]rconfig.LimitSettings{
		"arxiv":         {Rate: 1, IntervalSeconds: 3, Quota: 0},
		"github-search": {Rate: 10, IntervalSeconds: 60, Quota: 0},
		"context7":      {Rate: 60, IntervalSeconds: 60, Quota: 32},
		"deepwiki":      {Rate: 60, IntervalSeconds: 60, Quota: 0},
	}

	got := ratelimit.DefaultSettings()

	assert.Equal(t, firstReleaseIDs, sortedKeys(got))
	for _, id := range firstReleaseIDs {
		assert.Equal(t, want[id].Rate, got[id].Rate, "rate of %s", id)
		assert.Equal(t, want[id].IntervalSeconds, got[id].IntervalSeconds, "interval of %s", id)
		assert.Equal(t, want[id].Quota, got[id].Quota, "quota of %s", id)
		assert.Contains(t, []int{0, 10}, got[id].MaxWaitSeconds, "max wait of %s is unset or the default", id)
	}
	assert.Equal(t, 10, got["arxiv"].MaxWaitSeconds, "arXiv waits up to 10 s")
}

// EN: decodeLimits decodes the limits of a rendered configuration fragment, with or without the research key above them.
// RU: decodeLimits декодирует ограничения из сформированного фрагмента конфигурации с ключом research над ними или без него.
func decodeLimits(t testing.TB, data []byte) map[string]rconfig.LimitSettings {
	t.Helper()
	var doc map[string]yaml.Node
	require.NoError(t, yaml.Unmarshal(data, &doc))
	if research, ok := doc["research"]; ok {
		var inner map[string]yaml.Node
		require.NoError(t, research.Decode(&inner))
		doc = inner
	}
	node, ok := doc["limits"]
	require.True(t, ok, "the fragment has a limits key: %s", data)
	var limits map[string]rconfig.LimitSettings
	require.NoError(t, node.Decode(&limits))
	return limits
}

func TestDefaultConfigYAML_DecodesToDefaultSettings(t *testing.T) {
	data, err := ratelimit.DefaultConfigYAML()

	require.NoError(t, err)
	assert.Equal(t, ratelimit.DefaultSettings(), decodeLimits(t, data))
	assert.Equal(t, firstReleaseIDs, sortedKeys(decodeLimits(t, data)))
	assert.Contains(t, string(data), "limits:")
}

func TestDefaultConfigYAML_NamesSourceOfEachProvider(t *testing.T) {
	data, err := ratelimit.DefaultConfigYAML()
	require.NoError(t, err)
	lines := strings.Split(string(data), "\n")

	for id, source := range ratelimit.DefaultSources() {
		found := false
		for _, line := range lines {
			if strings.HasPrefix(strings.TrimSpace(line), "#") && strings.Contains(line, source) {
				found = true
			}
		}
		assert.True(t, found, "a comment line names the source of %s (%s)", id, source)
	}
	var unpublished bool
	for _, line := range lines {
		if strings.HasPrefix(strings.TrimSpace(line), "#") && strings.Contains(line, "deepwiki") && strings.Contains(strings.ToLower(line), "unpublished") {
			unpublished = true
		}
	}
	assert.True(t, unpublished, "the DeepWiki default is marked as unpublished in a comment")
}
