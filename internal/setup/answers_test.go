package setup

import (
	"math/rand"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const hValidAnswers = `version: 1
searxng:
  mode: external
  url: http://127.0.0.1:18080
  allow_public: false
providers: [arxiv, deepwiki, context7, github-search]
credentials:
  context7: env
  github-search: gh
clients: [claude, codex]
`

func TestLoadAnswers_AcceptsFullDocument(t *testing.T) {
	got, err := LoadAnswers(strings.NewReader(hValidAnswers))

	require.NoError(t, err)
	assert.Equal(t, 1, got.Version)
	assert.Equal(t, SearXNGChoice{Mode: "external", URL: "http://127.0.0.1:18080"}, got.SearXNG)
	assert.Equal(t, []string{"arxiv", "deepwiki", "context7", "github-search"}, got.Providers)
	assert.Equal(t, map[string]string{"context7": "env", "github-search": "gh"}, got.Credentials)
	assert.Equal(t, []string{"claude", "codex"}, got.Clients)
	assert.NoError(t, got.Validate())
}

func TestLoadAnswers_StrictDecodeRejectsUnknownKeys(t *testing.T) {
	tests := []struct {
		name string
		doc  string
		key  string
	}{
		{"top level key", "version: 1\nproviders: [arxiv]\nclients: [claude]\nextras: 1\n", "extras"},
		{"nested searxng key", "version: 1\nsearxng:\n  mode: none\n  bogus: 1\nproviders: []\nclients: []\n", "bogus"},
		{"unsupported version", "version: 2\nproviders: [arxiv]\nclients: [claude]\n", "version"},
		{"missing version", "providers: [arxiv]\nclients: [claude]\n", "version"},
		{"unknown searxng mode", "version: 1\nsearxng:\n  mode: docker\nproviders: []\nclients: []\n", "mode"},
		{"unknown client", "version: 1\nproviders: []\nclients: [vscode]\n", "clients"},
		{"unknown credential mode", "version: 1\nproviders: [context7]\ncredentials:\n  context7: ask\nclients: []\n", "credentials"},
		{"gh for a provider without gh", "version: 1\nproviders: [context7]\ncredentials:\n  context7: gh\nclients: []\n", "credentials"},
		{"external without url", "version: 1\nsearxng:\n  mode: external\nproviders: []\nclients: []\n", "url"},
		{"not a mapping", "- a\n- b\n", "answers"},
		{"empty document", "", "answers"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			_, err := LoadAnswers(strings.NewReader(tc.doc))

			hRequireFailure(t, err, tc.key)
			assert.ErrorIs(t, err, ErrInvalidAnswers)
		})
	}
}

func TestLoadAnswers_RejectsUnknownProviderAndPaidServices(t *testing.T) {
	for _, id := range []string{"semantic-scholar", "crawl4ai", "firecrawl", "openalex", "crossref", "tavily", "exa", "brave"} {
		t.Run(id, func(t *testing.T) {
			_, err := LoadAnswers(strings.NewReader("version: 1\nproviders: [arxiv, " + id + "]\nclients: [claude]\n"))

			hRequireFailure(t, err, "providers")
			assert.ErrorIs(t, err, ErrInvalidAnswers)
		})
	}
}

func TestLoadAnswers_RejectsSecretFields(t *testing.T) {
	const secret = "ghp_abcdefghijklmnopqrstuvwxyz0123456789"
	tests := []struct {
		name string
		doc  string
		key  string
	}{
		{"key field", "version: 1\nproviders: [context7]\nkey: " + secret + "\nclients: []\n", "key"},
		{"token field", "version: 1\nproviders: [github-search]\ntoken: " + secret + "\nclients: []\n", "token"},
		{"nested key field", "version: 1\nproviders: [context7]\ncredentials:\n  context7: env\n  key: " + secret + "\nclients: []\n", "credentials"},
		{"secret as credential mode", "version: 1\nproviders: [github-search]\ncredentials:\n  github-search: " + secret + "\nclients: []\n", "credentials"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			_, err := LoadAnswers(strings.NewReader(tc.doc))

			hRequireFailure(t, err, tc.key)
			assert.NotContains(t, err.Error(), secret, "the error must not echo a value that looks like a credential")
			assert.NotContains(t, err.Error(), "abcdefghijklmnop")
		})
	}
}

func TestLoadAnswers_RejectsOversizedInput(t *testing.T) {
	doc := "version: 1\nproviders: [arxiv]\nclients: [claude]\n# " + strings.Repeat("x", 70*1024) + "\n"

	_, err := LoadAnswers(strings.NewReader(doc))

	hRequireFailure(t, err)
	assert.ErrorIs(t, err, ErrInvalidAnswers)
}

func TestAnswers_ValidateTable(t *testing.T) {
	ok := Answers{Version: 1, SearXNG: SearXNGChoice{Mode: "managed"}, Providers: []string{"arxiv"}, Clients: []string{"claude"}}
	tests := []struct {
		name   string
		mutate func(a *Answers)
		part   string
	}{
		{"valid", func(*Answers) {}, ""},
		{"wrong version", func(a *Answers) { a.Version = 3 }, "version"},
		{"unknown provider", func(a *Answers) { a.Providers = []string{"semantic-scholar"} }, "providers"},
		{"unknown client", func(a *Answers) { a.Clients = []string{"cursor"} }, "clients"},
		{"unknown mode", func(a *Answers) { a.SearXNG.Mode = "k8s" }, "mode"},
		{"external without url", func(a *Answers) { a.SearXNG = SearXNGChoice{Mode: "external"} }, "url"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			a := ok
			tc.mutate(&a)

			err := a.Validate()

			if tc.part == "" {
				assert.NoError(t, err)
				return
			}
			hRequireFailure(t, err, tc.part)
			assert.ErrorIs(t, err, ErrInvalidAnswers)
		})
	}
}

func TestAnswers_NormalizeUsesCatalogOrderWithoutDuplicates(t *testing.T) {
	in := Answers{
		Version:   1,
		Providers: []string{"github-search", "arxiv", "arxiv", "context7"},
		Clients:   []string{"codex", "claude", "codex"},
	}

	got := in.Normalize()

	assert.Equal(t, []string{"arxiv", "context7", "github-search"}, got.Providers)
	assert.Equal(t, []string{"claude", "codex"}, got.Clients)
	assert.Equal(t, "none", got.SearXNG.Mode, "an empty mode defaults to none")
	again := got.Normalize()
	assert.Equal(t, got.Providers, again.Providers)
	assert.Equal(t, got.Clients, again.Clients)
	assert.Equal(t, got.SearXNG, again.SearXNG)
}

// EN: hAnswersCorpus builds answers texts from valid fragments, mutations and random bytes with a fixed seed.
// RU: hAnswersCorpus строит тексты ответов из корректных фрагментов, их искажений и случайных байтов с фиксированным зерном.
func hAnswersCorpus(rng *rand.Rand, n int) []string {
	fragments := []string{
		"version: 1\n", "version: 2\n", "version: [1]\n", "searxng:\n  mode: none\n", "searxng:\n  mode: managed\n",
		"searxng:\n  mode: external\n  url: http://127.0.0.1:18080\n", "searxng: 5\n", "providers: [arxiv, deepwiki]\n",
		"providers: [context7, github-search]\n", "providers: x\n", "providers: [semantic-scholar]\n", "providers: []\n",
		"credentials:\n  context7: env\n", "credentials:\n  github-search: gh\n", "credentials: [a]\n", "clients: [claude]\n",
		"clients: [claude, codex]\n", "clients: [vim]\n", "clients: {}\n", "token: abc\n", "&a [*a]\n", "{{{\n", "\t- x\n",
		"---\n", "...\n", "!!binary x\n", "version: 1\nversion: 1\n", "? complex\n: key\n", "providers: [arxiv,\n",
	}
	out := make([]string, 0, n+len(fragments))
	out = append(out, hValidAnswers, "version: 1\nproviders: [arxiv]\nclients: [claude]\n", "version: 1\nproviders: []\nclients: []\n")
	for range n {
		var b strings.Builder
		for range 1 + rng.Intn(6) {
			b.WriteString(fragments[rng.Intn(len(fragments))])
		}
		if rng.Intn(4) == 0 {
			raw := make([]byte, rng.Intn(48))
			rng.Read(raw)
			b.Write(raw)
		}
		out = append(out, b.String())
	}
	return out
}

func TestLoadAnswers_NeverPanicsAndAcceptedAnswersValidate(t *testing.T) {
	rng := rand.New(rand.NewSource(20261016))
	accepted := 0
	for _, text := range hAnswersCorpus(rng, 400) {
		var (
			got Answers
			err error
		)
		require.NotPanics(t, func() { got, err = LoadAnswers(strings.NewReader(text)) }, "input %q", text)
		require.NotErrorIs(t, err, ErrNotImplemented)
		if err != nil {
			continue
		}
		accepted++
		require.NoError(t, got.Validate(), "accepted answers must validate: %q", text)
	}
	assert.GreaterOrEqual(t, accepted, 3, "the corpus holds valid documents that must be accepted")
}
