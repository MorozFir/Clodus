package free_test

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/providers/free"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: decisionSettings are the providers and the per-class order of the decision report.
// RU: decisionSettings - провайдеры и порядок по классам из отчета о решении.
func decisionSettings() rconfig.Settings {
	s := testutil.Settings("arxiv", "deepwiki", "context7", "github-search", "searxng")
	s.Order = map[string][]string{
		"web":   {"searxng"},
		"docs":  {"deepwiki", "context7", "searxng"},
		"code":  {"deepwiki", "github-search"},
		"paper": {"arxiv", "searxng"},
	}
	return s
}

func registryWith(t *testing.T, secrets map[string]string) *provider.Registry {
	t.Helper()
	res := &testutil.Resolver{Values: secrets}
	providers := []provider.Provider{
		free.NewArxiv(),
		free.NewDeepWiki(),
		free.NewContext7(res),
		free.NewGitHubSearch(res),
	}
	reg, err := provider.NewStaticRegistry(context.Background(), providers, decisionSettings(), res)
	require.NoError(t, err)
	return reg
}

func ids(ps []provider.Provider) []string {
	out := make([]string, 0, len(ps))
	for _, p := range ps {
		out = append(out, p.Descriptor().ID)
	}
	return out
}

// EN: With no secrets only the keyless adapters are enabled and Context7 is disabled as no-credential.
// RU: Без секретов включены только адаптеры без ключа, а Context7 отключен как no-credential.
func TestRegistry_NoCredentialsEnablesKeylessOnly(t *testing.T) {
	reg := registryWith(t, nil)

	assert.Equal(t, []string{"deepwiki"}, ids(reg.Enabled(provider.ClassDocs)))
	assert.Equal(t, []string{"deepwiki", "github-search"}, ids(reg.Enabled(provider.ClassCode)))
	assert.Equal(t, []string{"arxiv"}, ids(reg.Enabled(provider.ClassPaper)))
	assert.Empty(t, reg.Enabled(provider.ClassWeb))
	reasons := map[string]string{}
	for _, e := range reg.List() {
		if !e.Enabled {
			reasons[e.Descriptor.ID] = e.Reason
		}
	}
	assert.Equal(t, map[string]string{"context7": provider.ReasonNoCredential}, reasons)
}

// EN: With the Context7 key the adapter appears in the docs order after DeepWiki.
// RU: С ключом Context7 адаптер появляется в порядке docs после DeepWiki.
func TestRegistry_Context7EnabledWithKey(t *testing.T) {
	reg := registryWith(t, map[string]string{"context7-api-key": context7Key})

	assert.Equal(t, []string{"deepwiki", "context7"}, ids(reg.Enabled(provider.ClassDocs)))
}

// EN: GitHub search stays enabled without a token and with one.
// RU: Поиск GitHub остается включенным и без токена, и с токеном.
func TestRegistry_GitHubStillEnabledWithoutToken(t *testing.T) {
	without := registryWith(t, nil)
	with := registryWith(t, map[string]string{"github-token": githubToken})

	assert.Contains(t, ids(without.Enabled(provider.ClassCode)), "github-search")
	assert.Contains(t, ids(with.Enabled(provider.ClassCode)), "github-search")
}
