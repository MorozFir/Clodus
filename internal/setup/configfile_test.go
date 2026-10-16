package setup

import (
	"math/rand"
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
)

var hAllProviders = []string{"arxiv", "deepwiki", "context7", "github-search"}

func hConfigPath(t *testing.T) string {
	t.Helper()
	return filepath.Join(t.TempDir(), ".clodus", "config.yaml")
}

// EN: hNorm turns a nil list into an empty one so that lists compare by content.
// RU: hNorm превращает nil-список в пустой, чтобы списки сравнивались по содержимому.
func hNorm(s []string) []string {
	if s == nil {
		return []string{}
	}
	return s
}

func hSearXNG() *rconfig.SearXNGSettings {
	return &rconfig.SearXNGSettings{BaseURL: rconfig.DefaultSearXNGURL}
}

func TestApplyConfig_WritesSelectedProvidersAndFilteredOrder(t *testing.T) {
	tests := []struct {
		name      string
		providers []string
		searxng   *rconfig.SearXNGSettings
		want      []string
		order     map[string][]string
	}{
		{
			"every provider and searxng",
			[]string{"github-search", "arxiv", "context7", "deepwiki"},
			hSearXNG(),
			[]string{"arxiv", "deepwiki", "context7", "github-search", "searxng"},
			map[string][]string{
				"web": {"searxng"}, "docs": {"deepwiki", "context7", "searxng"}, "code": {"deepwiki", "github-search"}, "paper": {"arxiv", "searxng"},
			},
		},
		{
			"arxiv only",
			[]string{"arxiv"},
			nil,
			[]string{"arxiv"},
			map[string][]string{"web": {}, "docs": {}, "code": {}, "paper": {"arxiv"}},
		},
		{
			"github search only",
			[]string{"github-search"},
			nil,
			[]string{"github-search"},
			map[string][]string{"web": {}, "docs": {}, "code": {"github-search"}, "paper": {}},
		},
		{
			"searxng only", nil, hSearXNG(),
			[]string{"searxng"},
			map[string][]string{"web": {"searxng"}, "docs": {"searxng"}, "code": {}, "paper": {"searxng"}},
		},
		{
			"nothing selected", nil, nil,
			nil,
			map[string][]string{"web": {}, "docs": {}, "code": {}, "paper": {}},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			path := hConfigPath(t)

			changed, err := ApplyConfig(path, NewConfigChange(tc.providers, tc.searxng))

			require.NoError(t, err)
			assert.True(t, changed)
			research := hResearchMap(t, path)
			assert.Equal(t, hNorm(tc.want), hNorm(hStringList(t, research["providers"])))
			order, ok := research["order"].(map[string]any)
			require.True(t, ok, "research.order is written")
			require.Len(t, order, 4, "every class is present, an empty class as an empty list")
			for class, want := range tc.order {
				got := hStringList(t, order[class])
				if len(want) == 0 {
					assert.Empty(t, got, class)
					assert.NotNil(t, order[class], "class %s is written as a list, not omitted", class)
					continue
				}
				assert.Equal(t, want, got, class)
			}
		})
	}
}

func TestApplyConfig_UnselectedProvidersAreAbsent(t *testing.T) {
	path := hConfigPath(t)
	hWrite(t, path, `research:
  providers: [arxiv, deepwiki, context7, github-search, searxng]
  order:
    web: [searxng]
    docs: [deepwiki, context7, searxng]
    code: [deepwiki, github-search]
    paper: [arxiv, searxng]
  limits:
    arxiv: {rate: 1, interval_seconds: 3, max_wait_seconds: 10, quota: 0}
    deepwiki: {rate: 60, interval_seconds: 60, max_wait_seconds: 5, quota: 0}
    context7: {rate: 60, interval_seconds: 60, max_wait_seconds: 5, quota: 32}
  searxng:
    base_url: http://127.0.0.1:18080
`)

	changed, err := ApplyConfig(path, NewConfigChange([]string{"arxiv"}, nil))

	require.NoError(t, err)
	assert.True(t, changed)
	research := hResearchMap(t, path)
	assert.Equal(t, []string{"arxiv"}, hStringList(t, research["providers"]))
	order := research["order"].(map[string]any)
	for class, v := range order {
		for _, id := range hStringList(t, v) {
			assert.Equal(t, "arxiv", id, "class %s keeps only the selected provider", class)
		}
	}
	limits, _ := research["limits"].(map[string]any)
	assert.Contains(t, limits, "arxiv")
	assert.NotContains(t, limits, "deepwiki")
	assert.NotContains(t, limits, "context7")
	assert.NotContains(t, research, "searxng", "research.searxng is removed when SearXNG is not selected")
}

func TestApplyConfig_PreservesOtherSectionsKeysAndComments(t *testing.T) {
	path := hConfigPath(t)
	hWrite(t, path, `# head comment of the file
other_tool:
  retention_days: 30 # keep this value comment
research:
  # comment above timeout
  timeout_seconds: 33
  guard:
    max_code_fragment: 90
  providers: [deepwiki]
trailing_section:
  key: value
`)

	_, err := ApplyConfig(path, NewConfigChange([]string{"arxiv"}, hSearXNG()))

	require.NoError(t, err)
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	text := string(data)
	assert.Contains(t, text, "# head comment of the file")
	assert.Contains(t, text, "# keep this value comment")
	assert.Contains(t, text, "# comment above timeout")
	assert.Contains(t, text, "trailing_section")
	research := hResearchMap(t, path)
	assert.EqualValues(t, 33, research["timeout_seconds"])
	assert.Equal(t, map[string]any{"max_code_fragment": 90}, research["guard"])
	assert.Equal(t, []string{"arxiv", "searxng"}, hStringList(t, research["providers"]))
	settings := hLoadResearch(t, path)
	assert.Equal(t, 33, settings.TimeoutSeconds)
	assert.Equal(t, 90, settings.Guard.MaxCodeFragment)
}

func TestApplyConfig_ResultLoadsThroughResearchConfig(t *testing.T) {
	path := hConfigPath(t)
	searxng := &rconfig.SearXNGSettings{BaseURL: "http://127.0.0.1:18080", AllowPublic: false, TimeoutSeconds: 7}

	_, err := ApplyConfig(path, NewConfigChange(hAllProviders, searxng))

	require.NoError(t, err)
	settings := hLoadResearch(t, path)
	assert.Equal(t, []string{"arxiv", "deepwiki", "context7", "github-search", "searxng"}, settings.Providers)
	assert.Equal(t, []string{"searxng"}, settings.Order["web"])
	assert.Equal(t, []string{"deepwiki", "context7", "searxng"}, settings.Order["docs"])
	assert.Equal(t, []string{"deepwiki", "github-search"}, settings.Order["code"])
	assert.Equal(t, []string{"arxiv", "searxng"}, settings.Order["paper"])
	assert.Equal(t, *searxng, settings.SearXNG)
}

func TestApplyConfig_WritesDefaultLimitsOfSelectedProviders(t *testing.T) {
	for _, id := range hAllProviders {
		t.Run(id, func(t *testing.T) {
			path := hConfigPath(t)

			_, err := ApplyConfig(path, NewConfigChange([]string{id}, nil))

			require.NoError(t, err)
			settings := hLoadResearch(t, path)
			require.Contains(t, settings.Limits, id)
			assert.Equal(t, ratelimit.DefaultSettings()[id], settings.Limits[id])
		})
	}
}

func TestApplyConfig_LimitsEqualRatelimitDefaultSettings(t *testing.T) {
	path := hConfigPath(t)

	_, err := ApplyConfig(path, NewConfigChange(hAllProviders, hSearXNG()))

	require.NoError(t, err)
	settings := hLoadResearch(t, path)
	assert.Equal(t, ratelimit.DefaultSettings(), settings.Limits, "searxng has no published default and gets no entry")
}

func TestApplyConfig_LimitsOfUnselectedProvidersAbsent(t *testing.T) {
	path := hConfigPath(t)

	_, err := ApplyConfig(path, NewConfigChange([]string{"arxiv", "deepwiki"}, nil))

	require.NoError(t, err)
	settings := hLoadResearch(t, path)
	assert.Len(t, settings.Limits, 2)
	assert.Contains(t, settings.Limits, "arxiv")
	assert.Contains(t, settings.Limits, "deepwiki")
}

func TestApplyConfig_SearXNGWrittenOnlyWhenSelected(t *testing.T) {
	path := hConfigPath(t)
	_, err := ApplyConfig(path, NewConfigChange([]string{"arxiv"}, nil))
	require.NoError(t, err)
	assert.NotContains(t, hResearchMap(t, path), "searxng")

	_, err = ApplyConfig(path, NewConfigChange([]string{"arxiv"}, &rconfig.SearXNGSettings{BaseURL: "http://10.0.0.5:8080", AllowPublic: false}))

	require.NoError(t, err)
	assert.Equal(t, rconfig.SearXNGSettings{BaseURL: "http://10.0.0.5:8080"}, hLoadResearch(t, path).SearXNG)
}

func TestApplyConfig_CreatesMissingFileAndDirectory(t *testing.T) {
	path := filepath.Join(t.TempDir(), "nested", ".clodus", "config.yaml")

	changed, err := ApplyConfig(path, NewConfigChange([]string{"arxiv"}, nil))

	require.NoError(t, err)
	assert.True(t, changed)
	assert.FileExists(t, path)
}

func TestApplyConfig_InvalidYAMLIsNotOverwritten(t *testing.T) {
	path := hConfigPath(t)
	const broken = "research: [unclosed\n  - : :\n"
	hWrite(t, path, broken)

	changed, err := ApplyConfig(path, NewConfigChange([]string{"arxiv"}, nil))

	hRequireFailure(t, err)
	assert.False(t, changed)
	data, rerr := os.ReadFile(path)
	require.NoError(t, rerr)
	assert.Equal(t, broken, string(data))
}

func TestApplyConfig_IdenticalContentIsNotWritten(t *testing.T) {
	path := hConfigPath(t)
	change := NewConfigChange(hAllProviders, hSearXNG())
	changed, err := ApplyConfig(path, change)
	require.NoError(t, err)
	require.True(t, changed)
	hAgeFiles(t, filepath.Dir(path))
	before := hSnapshot(t, filepath.Dir(path))

	changed, err = ApplyConfig(path, change)

	require.NoError(t, err)
	assert.False(t, changed)
	assert.Equal(t, before, hSnapshot(t, filepath.Dir(path)), "content and modification time stay")
}

func TestApplyConfig_WriteIsAtomicThroughRename(t *testing.T) {
	path := hConfigPath(t)
	const old = "research:\n  providers: [deepwiki]\n"
	hWrite(t, path, old)
	link := filepath.Join(filepath.Dir(path), "old-inode.yaml")
	require.NoError(t, os.Link(path, link))

	changed, err := ApplyConfig(path, NewConfigChange([]string{"arxiv"}, nil))

	require.NoError(t, err)
	require.True(t, changed)
	data, rerr := os.ReadFile(link)
	require.NoError(t, rerr)
	assert.Equal(t, old, string(data), "the old file is replaced by a rename, never rewritten in place")
	entries, rerr := os.ReadDir(filepath.Dir(path))
	require.NoError(t, rerr)
	var names []string
	for _, e := range entries {
		names = append(names, e.Name())
	}
	assert.ElementsMatch(t, []string{"config.yaml", "old-inode.yaml"}, names, "no temporary file stays behind")
}

func TestReadSelection_ReturnsProvidersAndSearXNG(t *testing.T) {
	path := hConfigPath(t)
	_, err := ApplyConfig(path, NewConfigChange([]string{"arxiv", "context7"}, &rconfig.SearXNGSettings{BaseURL: "http://127.0.0.1:18080"}))
	require.NoError(t, err)

	got, err := ReadSelection(path)

	require.NoError(t, err)
	assert.Equal(t, []string{"arxiv", "context7", "searxng"}, got.Providers)
	assert.Equal(t, "http://127.0.0.1:18080", got.SearXNG.BaseURL)
}

func TestReadSelection_MissingFileIsEmptySelection(t *testing.T) {
	got, err := ReadSelection(hConfigPath(t))

	require.NoError(t, err)
	assert.Empty(t, got.Providers)
	assert.Empty(t, got.SearXNG.BaseURL)
}

func TestApplyConfig_PropertyProviderSubsetsStayInsideTheSelection(t *testing.T) {
	rng := rand.New(rand.NewSource(1016))
	for range 40 {
		var subset []string
		for _, id := range hAllProviders {
			if rng.Intn(2) == 0 {
				subset = append(subset, id)
			}
		}
		var searxng *rconfig.SearXNGSettings
		allowed := map[string]bool{}
		for _, id := range subset {
			allowed[id] = true
		}
		if rng.Intn(2) == 0 {
			searxng = hSearXNG()
			allowed["searxng"] = true
		}
		path := hConfigPath(t)

		_, err := ApplyConfig(path, NewConfigChange(subset, searxng))

		require.NoError(t, err)
		settings := hLoadResearch(t, path)
		for _, id := range settings.Providers {
			require.True(t, allowed[id], "provider %s is outside the selection %v", id, subset)
		}
		for class, ids := range settings.Order {
			for _, id := range ids {
				require.True(t, allowed[id], "order %s holds %s outside the selection %v", class, id, subset)
			}
		}
		for _, id := range subset {
			require.Contains(t, settings.Providers, id)
		}
		require.Len(t, settings.Providers, len(allowed))
	}
}
