package setup

import (
	"io"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// EN: hPromptInput renders answers as the lines a person types: SearXNG, providers, one line per selected provider
// EN: with a key, clients.
// RU: hPromptInput отображает ответы как строки, которые вводит человек: SearXNG, провайдеры, по строке на выбранного
// RU: провайдера с ключом, клиенты.
func hPromptInput(a Answers) string {
	var lines []string
	switch a.SearXNG.Mode {
	case "external":
		lines = append(lines, a.SearXNG.URL)
		if a.SearXNG.AllowPublic {
			lines = append(lines, "yes")
		}
	case "", "none":
		lines = append(lines, "none")
	default:
		lines = append(lines, a.SearXNG.Mode)
	}
	lines = append(lines, strings.Join(a.Providers, ","))
	for _, e := range Catalog() {
		if e.Credential == "keyless" || !hHas(a.Providers, e.ID) {
			continue
		}
		mode := a.Credentials[e.ID]
		if mode == "" {
			mode = "env"
		}
		lines = append(lines, mode)
	}
	lines = append(lines, strings.Join(a.Clients, ","))
	return strings.Join(lines, "\n") + "\n"
}

func hHas(list []string, v string) bool {
	for _, s := range list {
		if s == v {
			return true
		}
	}
	return false
}

// EN: hNormMap turns a nil map into an empty one so that maps compare by content.
// RU: hNormMap превращает nil-словарь в пустой, чтобы словари сравнивались по содержимому.
func hNormMap(m map[string]string) map[string]string {
	if m == nil {
		return map[string]string{}
	}
	return m
}

func TestPrompt_ProducesAnswersEqualToFile(t *testing.T) {
	tests := []struct {
		name  string
		input string
		file  string
	}{
		{
			"managed with every provider",
			"managed\narxiv,deepwiki,context7,github-search\nenv\ngh\nclaude,codex\n",
			"version: 1\nsearxng:\n  mode: managed\nproviders: [arxiv, deepwiki, context7, github-search]\n" +
				"credentials:\n  context7: env\n  github-search: gh\nclients: [claude, codex]\n",
		},
		{
			"external instance with keyless providers and padding",
			"http://127.0.0.1:18080\n arxiv , deepwiki \nclaude\n",
			"version: 1\nsearxng:\n  mode: external\n  url: http://127.0.0.1:18080\nproviders: [arxiv, deepwiki]\nclients: [claude]\n",
		},
		{
			"skipped keys and one client",
			"none\ngithub-search,context7\nskip\nskip\ncodex\n",
			"version: 1\nproviders: [context7, github-search]\ncredentials:\n  context7: skip\n  github-search: skip\nclients: [codex]\n",
		},
		{
			"nothing selected",
			"none\n\n\n",
			"version: 1\nproviders: []\nclients: []\n",
		},
		{
			"empty credential line means env",
			"\ncontext7\n\nclaude\n",
			"version: 1\nproviders: [context7]\ncredentials:\n  context7: env\nclients: [claude]\n",
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			want, err := LoadAnswers(strings.NewReader(tc.file))
			require.NoError(t, err)
			want = want.Normalize()
			f := hNewFixture(t)
			f.In = strings.NewReader(tc.input)

			got, err := Prompt(f.Env())

			require.NoError(t, err)
			assert.Equal(t, 1, got.Version)
			assert.Equal(t, want.SearXNG, got.SearXNG)
			assert.Equal(t, hNorm(want.Providers), hNorm(got.Providers))
			assert.Equal(t, hNormMap(want.Credentials), hNormMap(got.Credentials))
			assert.Equal(t, hNorm(want.Clients), hNorm(got.Clients))
			assert.Empty(t, got.Keys, "no key was typed")
		})
	}
}

func TestPrompt_ShowsTheCatalogLinesBeforeTheProviderQuestion(t *testing.T) {
	f := hNewFixture(t)
	f.In = strings.NewReader("none\narxiv\nclaude\n")

	_, err := Prompt(f.Env())

	require.NoError(t, err)
	var catalog strings.Builder
	require.NoError(t, RenderCatalog(&catalog))
	require.NotEmpty(t, catalog.String())
	assert.Contains(t, f.Out.String(), catalog.String())
}

func TestPrompt_KeyEntryIsNotEchoed(t *testing.T) {
	const key = "ctx7-typed-secret-998877"
	f := hNewFixture(t)
	f.In = strings.NewReader("none\ncontext7\nprompt\nclaude\n")
	secretCalls := 0
	f.Secret = func() (string, error) {
		secretCalls++
		return key, nil
	}

	got, err := Prompt(f.Env())

	require.NoError(t, err)
	assert.Equal(t, 1, secretCalls, "the key is read once, through the no-echo reader")
	assert.Equal(t, "prompt", got.Credentials["context7"])
	assert.Equal(t, map[string]string{"context7": key}, got.Keys)
	assert.NotContains(t, f.Output(), key, "the prompt never prints the key")
	assert.Equal(t, []string{"claude"}, got.Clients, "the lines around the key are still read from the input")
}

func TestPrompt_KeyFallsBackToInputLineWithoutReadSecret(t *testing.T) {
	const key = "ctx7-typed-line-554433"
	f := hNewFixture(t)
	f.In = strings.NewReader("none\ncontext7\nprompt\n" + key + "\nclaude\n")

	got, err := Prompt(f.Env())

	require.NoError(t, err)
	assert.Equal(t, map[string]string{"context7": key}, got.Keys)
	assert.NotContains(t, f.Output(), key)
	assert.Equal(t, []string{"claude"}, got.Clients)
}

func TestPrompt_ExternalPublicHostAsksForConfirmation(t *testing.T) {
	tests := []struct {
		name  string
		input string
		want  SearXNGChoice
	}{
		{"confirmed", "http://8.8.8.8:8080\nyes\narxiv\nclaude\n", SearXNGChoice{Mode: "external", URL: "http://8.8.8.8:8080", AllowPublic: true}},
		{"declined", "http://8.8.8.8:8080\nno\narxiv\nclaude\n", SearXNGChoice{Mode: "external", URL: "http://8.8.8.8:8080"}},
		{"private host asks nothing", "http://192.168.1.9:8080\narxiv\nclaude\n", SearXNGChoice{Mode: "external", URL: "http://192.168.1.9:8080"}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := hNewFixture(t)
			f.In = strings.NewReader(tc.input)

			got, err := Prompt(f.Env())

			require.NoError(t, err)
			assert.Equal(t, tc.want, got.SearXNG)
			assert.Equal(t, []string{"arxiv"}, got.Providers)
			assert.Equal(t, []string{"claude"}, got.Clients)
		})
	}
}

func TestPrompt_UnknownProviderIsAnError(t *testing.T) {
	f := hNewFixture(t)
	f.In = strings.NewReader("none\narxiv,semantic-scholar\nclaude\n")

	_, err := Prompt(f.Env())

	hRequireFailure(t, err, "providers")
	assert.ErrorIs(t, err, ErrInvalidAnswers)
}

func TestPrompt_EndOfInputBeforeLastQuestionWritesNothing(t *testing.T) {
	tests := []struct {
		name  string
		input string
	}{
		{"empty input", ""},
		{"after searxng", "none\n"},
		{"after providers", "none\narxiv,context7\n"},
		{"after credential line", "none\narxiv,context7\nenv\n"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := hNewFixture(t)
			hSeedProject(t, f)
			before := hSnapshot(t, f.Dirs()...)
			f.In = strings.NewReader(tc.input)

			_, err := Prompt(f.Env())

			hRequireFailure(t, err)
			assert.ErrorIs(t, err, io.ErrUnexpectedEOF, "the error reports the end of input")
			assert.Equal(t, before, hSnapshot(t, f.Dirs()...))
			assert.Empty(t, f.Keys.Sets())
			assert.Empty(t, f.Runner.Calls())
		})
	}
}
