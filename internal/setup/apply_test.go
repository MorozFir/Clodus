package setup

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/agentdef"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: hUpLine is the exact docker command that starts the managed SearXNG for the fixture.
// RU: hUpLine - точная команда docker, запускающая управляемый SearXNG для окружения.
func hUpLine(f *hFixture) string {
	return "docker compose -f " + filepath.Join(f.Source, "deploy", "compose.yaml") + " --profile searxng up -d --wait searxng"
}

// EN: hFullAnswers selects every provider, managed SearXNG and both clients; keys come from the environment and gh.
// RU: hFullAnswers выбирает всех провайдеров, управляемый SearXNG и обоих клиентов; ключи берутся из окружения и gh.
func hFullAnswers() Answers {
	a := hAnswers(hAllProviders, "claude", "codex")
	a.SearXNG = SearXNGChoice{Mode: "managed"}
	a.Credentials = map[string]string{"context7": "env", "github-search": "gh"}
	return a
}

// EN: hSeedProject writes files of a user project that setup must not damage or, on failure, leave untouched.
// RU: hSeedProject записывает файлы пользовательского проекта, которые setup не должен портить или, при сбое, менять.
func hSeedProject(t *testing.T, f *hFixture) {
	t.Helper()
	hWrite(t, f.ConfigPath(), "other_tool:\n  keep: 1\nresearch:\n  providers: [deepwiki]\n")
	hWrite(t, filepath.Join(f.Root, ".mcp.json"), `{"mcpServers":{"other":{"command":"x"}}}`+"\n")
	hWrite(t, filepath.Join(f.CodexDir, "config.toml"), "model = \"x\"\n")
	hAgeFiles(t, f.Dirs()...)
}

func TestApply_ProviderSelectionReachesConfig(t *testing.T) {
	f := hNewFixture(t)

	hMustApply(t, f, hAnswers([]string{"deepwiki", "arxiv"}), ApplyOptions{})

	settings := hLoadResearch(t, f.ConfigPath())
	assert.Equal(t, []string{"arxiv", "deepwiki"}, settings.Providers)
	assert.Empty(t, settings.Order["web"])
	assert.Equal(t, []string{"deepwiki"}, settings.Order["docs"])
	assert.Equal(t, []string{"deepwiki"}, settings.Order["code"])
	assert.Equal(t, []string{"arxiv"}, settings.Order["paper"])
	assert.Contains(t, settings.Limits, "arxiv")
	assert.Contains(t, settings.Limits, "deepwiki")
	assert.NotContains(t, settings.Limits, "context7")
}

func TestApply_ManagedSearXNGWritesConfigOnlyAfterHealthyProbe(t *testing.T) {
	f := hNewFixture(t)
	existedAtProbe := true
	f.Probe.OnCall = func() {
		_, err := os.Stat(f.ConfigPath())
		existedAtProbe = err == nil
	}
	a := hAnswers([]string{"arxiv"})
	a.SearXNG = SearXNGChoice{Mode: "managed"}

	hMustApply(t, f, a, ApplyOptions{})

	assert.False(t, existedAtProbe, "the configuration does not exist before the probe answers")
	calls := f.Probe.Calls()
	require.Len(t, calls, 1)
	assert.Equal(t, rconfig.DefaultSearXNGURL, calls[0].BaseURL)
	assert.FileExists(t, f.ConfigPath())
	lines := f.Runner.Lines()
	require.GreaterOrEqual(t, len(lines), 2)
	assert.Equal(t, "docker compose version", lines[0])
	assert.Equal(t, hUpLine(f), lines[1])
	ups := 0
	for _, l := range lines {
		if strings.Contains(l, " up ") {
			ups++
		}
	}
	assert.Equal(t, 1, ups)
}

func TestApply_ManagedSearXNGRoutesWebClassToSearXNG(t *testing.T) {
	f := hNewFixture(t)
	a := hAnswers([]string{"arxiv", "deepwiki"})
	a.SearXNG = SearXNGChoice{Mode: "managed"}

	hMustApply(t, f, a, ApplyOptions{})

	settings := hLoadResearch(t, f.ConfigPath())
	assert.Equal(t, []string{"arxiv", "deepwiki", "searxng"}, settings.Providers)
	assert.Equal(t, []string{"searxng"}, settings.Order["web"])
	assert.Equal(t, []string{"deepwiki", "searxng"}, settings.Order["docs"])
	assert.Equal(t, []string{"arxiv", "searxng"}, settings.Order["paper"])
	assert.Equal(t, rconfig.DefaultSearXNGURL, settings.SearXNG.BaseURL)
	assert.False(t, settings.SearXNG.AllowPublic)
}

func TestApply_ManagedSearXNGFailuresLeaveConfigUnchanged(t *testing.T) {
	tests := []struct {
		name  string
		setup func(f *hFixture)
		part  string
	}{
		{"compose up fails", func(f *hFixture) {
			f.Runner.Handler = func(c hRunCall) ([]byte, error) {
				if strings.Contains(c.Line(), " up ") {
					return []byte("pull access denied for searxng\n"), errors.New("exit status 1")
				}
				return []byte("ok\n"), nil
			}
		}, "pull access denied for searxng"},
		{"compose up times out", func(f *hFixture) {
			f.Runner.Handler = func(c hRunCall) ([]byte, error) {
				if strings.Contains(c.Line(), " up ") {
					return nil, context.DeadlineExceeded
				}
				return []byte("ok\n"), nil
			}
		}, "deadline"},
		{"probe misconfigured", func(f *hFixture) {
			f.Probe.Health = backends.Health{Status: backends.StatusMisconfigured, Message: "probe-message-misconfigured"}
		}, "probe-message-misconfigured"},
		{"probe unreachable", func(f *hFixture) {
			f.Probe.Health = backends.Health{Status: backends.StatusUnreachable, Message: "probe-message-unreachable"}
		}, "probe-message-unreachable"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("CLODUS_CANARY_ENV", "canary-env-value-9904")
			f := hNewFixture(t)
			hSeedProject(t, f)
			tc.setup(f)
			before := hSnapshot(t, f.ConfigPath())
			a := hAnswers([]string{"arxiv"})
			a.SearXNG = SearXNGChoice{Mode: "managed"}

			_, err := Apply(context.Background(), f.Env(), a, ApplyOptions{})

			hRequireFailure(t, err, tc.part)
			assert.Equal(t, before, hSnapshot(t, f.ConfigPath()), "the configuration is unchanged")
			assert.NotContains(t, err.Error(), "canary-env-value-9904")
			assert.NotContains(t, f.Output(), "canary-env-value-9904")
		})
	}
}

func TestApply_NoServiceStartsNothingAndLeavesSearXNGDisabled(t *testing.T) {
	f := hNewFixture(t)

	hMustApply(t, f, hAnswers([]string{"arxiv", "deepwiki"}), ApplyOptions{})

	assert.Empty(t, f.Runner.Calls(), "no program is run")
	assert.Empty(t, f.Probe.Calls())
	research := hResearchMap(t, f.ConfigPath())
	assert.NotContains(t, research, "searxng")
	assert.NotContains(t, hStringList(t, research["providers"]), "searxng")
	order := research["order"].(map[string]any)
	assert.Empty(t, hStringList(t, order["web"]), "the web class has no provider")
}

func TestApply_NoServiceDoesNotRequireDocker(t *testing.T) {
	f := hNewFixture(t)
	f.Path.Remove("docker")

	_, err := Apply(context.Background(), f.Env(), hAnswers([]string{"arxiv"}), ApplyOptions{})

	require.NoError(t, err)
	assert.FileExists(t, f.ConfigPath())
}

func TestApply_DockerMissingReportsPrerequisiteAndChangesNothing(t *testing.T) {
	f := hNewFixture(t)
	hSeedProject(t, f)
	f.Path.Remove("docker")
	before := hSnapshot(t, f.Dirs()...)
	a := hAnswers([]string{"arxiv"})
	a.SearXNG = SearXNGChoice{Mode: "managed"}

	_, err := Apply(context.Background(), f.Env(), a, ApplyOptions{})

	hRequireFailure(t, err, "docker")
	assert.Equal(t, before, hSnapshot(t, f.Dirs()...))
	hNoDockerCalls(t, f)
	assert.Empty(t, f.Probe.Calls())
}

func TestApply_ComposePluginMissingReportsPrerequisite(t *testing.T) {
	f := hNewFixture(t)
	hSeedProject(t, f)
	f.Runner.Handler = func(c hRunCall) ([]byte, error) {
		if c.Line() == "docker compose version" {
			return []byte("docker: 'compose' is not a docker command.\n"), errors.New("exit status 1")
		}
		return []byte("ok\n"), nil
	}
	before := hSnapshot(t, f.Dirs()...)
	a := hAnswers([]string{"arxiv"})
	a.SearXNG = SearXNGChoice{Mode: "managed"}

	_, err := Apply(context.Background(), f.Env(), a, ApplyOptions{})

	hRequireFailure(t, err, "compose")
	assert.Equal(t, before, hSnapshot(t, f.Dirs()...))
	hNoDockerCalls(t, f)
}

func TestApply_DockerCheckRunsBeforeAnyWrite(t *testing.T) {
	f := hNewFixture(t)
	hSeedProject(t, f)
	f.Path.Remove("docker")
	f.EnvVars["CLODUS_CONTEXT7_API_KEY"] = "ctx7-would-be-stored"
	before := hSnapshot(t, f.Dirs()...)

	_, err := Apply(context.Background(), f.Env(), hFullAnswers(), ApplyOptions{})

	hRequireFailure(t, err, "docker")
	assert.Equal(t, before, hSnapshot(t, f.Dirs()...), "configuration, client files and Codex files are unchanged")
	assert.Empty(t, f.Keys.Sets(), "no credential is stored")
	assert.Empty(t, f.Runner.Calls(), "not even gh runs")
	assert.Empty(t, f.Probe.Calls())
}

func TestApply_ExternalInstanceWritesURLAfterHealthyProbe(t *testing.T) {
	srv := hSearXNGServer(t, 200, `{"results":[]}`)
	f := hNewFixture(t)
	f.ProbeFn = hRealProbe
	f.Path.Remove("docker")
	a := hAnswers([]string{"arxiv"})
	a.SearXNG = SearXNGChoice{Mode: "external", URL: srv.URL}

	hMustApply(t, f, a, ApplyOptions{})

	settings := hLoadResearch(t, f.ConfigPath())
	assert.Equal(t, srv.URL, settings.SearXNG.BaseURL)
	assert.Contains(t, settings.Providers, "searxng")
	assert.Equal(t, []string{"searxng"}, settings.Order["web"])
	assert.Empty(t, f.Runner.Calls(), "an existing instance is not started")
}

func TestApply_ExternalInstanceUnhealthyLeavesConfigUnchanged(t *testing.T) {
	f := hNewFixture(t)
	hSeedProject(t, f)
	f.Probe.Health = backends.Health{Status: backends.StatusMisconfigured, Message: "probe-says-no-json"}
	before := hSnapshot(t, f.ConfigPath())
	a := hAnswers([]string{"arxiv"})
	a.SearXNG = SearXNGChoice{Mode: "external", URL: "http://127.0.0.1:18080"}

	_, err := Apply(context.Background(), f.Env(), a, ApplyOptions{})

	hRequireFailure(t, err, "probe-says-no-json")
	assert.Equal(t, before, hSnapshot(t, f.ConfigPath()))
	require.Len(t, f.Probe.Calls(), 1)
	assert.Equal(t, "http://127.0.0.1:18080", f.Probe.Calls()[0].BaseURL)
}

func TestApply_ExternalPublicHostNeedsAllowPublic(t *testing.T) {
	t.Run("without confirmation", func(t *testing.T) {
		f := hNewFixture(t)
		hSeedProject(t, f)
		before := hSnapshot(t, f.Dirs()...)
		a := hAnswers([]string{"arxiv"})
		a.SearXNG = SearXNGChoice{Mode: "external", URL: "http://8.8.8.8:8080"}

		_, err := Apply(context.Background(), f.Env(), a, ApplyOptions{})

		hRequireFailure(t, err, "allow_public")
		assert.Empty(t, f.Probe.Calls(), "rejected before any request")
		assert.Equal(t, before, hSnapshot(t, f.Dirs()...))
	})
	t.Run("with confirmation", func(t *testing.T) {
		f := hNewFixture(t)
		a := hAnswers([]string{"arxiv"})
		a.SearXNG = SearXNGChoice{Mode: "external", URL: "http://8.8.8.8:8080", AllowPublic: true}

		hMustApply(t, f, a, ApplyOptions{})

		require.Len(t, f.Probe.Calls(), 1)
		assert.True(t, f.Probe.Calls()[0].AllowPublic)
		settings := hLoadResearch(t, f.ConfigPath())
		assert.True(t, settings.SearXNG.AllowPublic)
		assert.Equal(t, "http://8.8.8.8:8080", settings.SearXNG.BaseURL)
	})
}

func TestApply_ExternalInstanceWithCredentialsIsRejectedBeforeAnyRequest(t *testing.T) {
	f := hNewFixture(t)
	hSeedProject(t, f)
	before := hSnapshot(t, f.Dirs()...)
	a := hAnswers([]string{"arxiv"})
	a.SearXNG = SearXNGChoice{Mode: "external", URL: "http://admin:s3cr3t-pass@127.0.0.1:8080"}

	_, err := Apply(context.Background(), f.Env(), a, ApplyOptions{})

	hRequireFailure(t, err, "credentials")
	assert.NotContains(t, err.Error(), "s3cr3t-pass")
	assert.NotContains(t, f.Output(), "s3cr3t-pass")
	assert.Empty(t, f.Probe.Calls())
	assert.Equal(t, before, hSnapshot(t, f.Dirs()...))
}

func TestApply_InvalidAnswersAreRejectedBeforeAnyEffect(t *testing.T) {
	tests := []struct {
		name   string
		mutate func(a *Answers)
		part   string
	}{
		{"unknown provider", func(a *Answers) { a.Providers = []string{"semantic-scholar"} }, "providers"},
		{"wrong version", func(a *Answers) { a.Version = 7 }, "version"},
		{"unknown client", func(a *Answers) { a.Clients = []string{"cursor"} }, "clients"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := hNewFixture(t)
			hSeedProject(t, f)
			before := hSnapshot(t, f.Dirs()...)
			a := hFullAnswers()
			tc.mutate(&a)

			_, err := Apply(context.Background(), f.Env(), a, ApplyOptions{})

			hRequireFailure(t, err, tc.part)
			assert.ErrorIs(t, err, ErrInvalidAnswers)
			assert.Equal(t, before, hSnapshot(t, f.Dirs()...))
			assert.Empty(t, f.Runner.Calls())
		})
	}
}

// EN: hFullEnvironment gives the fixture the keys that the full answers read from the environment and from gh.
// RU: hFullEnvironment дает окружению ключи, которые полные ответы читают из окружения и из gh.
func hFullEnvironment(f *hFixture) {
	f.EnvVars["CLODUS_CONTEXT7_API_KEY"] = "ctx7-env-key-0001"
}

func TestApply_AnswersRunAndPromptRunProduceIdenticalFiles(t *testing.T) {
	a := hFullAnswers().Normalize()
	fromAnswers := hNewFixture(t)
	hFullEnvironment(fromAnswers)
	fromPrompt := hNewFixture(t)
	hFullEnvironment(fromPrompt)
	fromPrompt.In = strings.NewReader(hPromptInput(a))

	hMustApply(t, fromAnswers, a, ApplyOptions{})
	asked, err := Prompt(fromPrompt.Env())
	require.NoError(t, err)
	hMustApply(t, fromPrompt, asked, ApplyOptions{})

	left := hContents(hSnapshot(t, fromAnswers.Dirs()...))
	right := hContents(hSnapshot(t, fromPrompt.Dirs()...))
	require.NotEmpty(t, left)
	assert.Equal(t, left, right, "config, .mcp.json, Codex config and rendered forms are identical")
	assert.Equal(t, fromAnswers.Keys.Sets(), fromPrompt.Keys.Sets())
	// EN: the source directories of the two fixtures differ, so the compose path is compared without them.
	// RU: каталоги источника двух окружений различаются, поэтому путь compose сравнивается без них.
	assert.Equal(t, hRunnerLinesWithoutSource(fromAnswers), hRunnerLinesWithoutSource(fromPrompt))
}

// EN: hRunnerLinesWithoutSource returns the recorded command lines with the source directory of the fixture replaced by a marker.
// RU: hRunnerLinesWithoutSource возвращает записанные строки команд, заменяя каталог источника окружения маркером.
func hRunnerLinesWithoutSource(f *hFixture) []string {
	lines := f.Runner.Lines()
	out := make([]string, 0, len(lines))
	for _, line := range lines {
		out = append(out, strings.ReplaceAll(line, f.Source, "<source>"))
	}
	return out
}

// EN: hRandomAnswers draws valid answers: a provider subset, a SearXNG choice, a client subset and key sources.
// RU: hRandomAnswers выбирает корректные ответы: подмножество провайдеров, выбор SearXNG, подмножество клиентов и источники ключей.
func hRandomAnswers(rng *rand.Rand) Answers {
	a := Answers{Version: 1, Credentials: map[string]string{}}
	for _, id := range hAllProviders {
		if rng.Intn(2) == 0 {
			a.Providers = append(a.Providers, id)
		}
	}
	switch rng.Intn(3) {
	case 0:
		a.SearXNG = SearXNGChoice{Mode: "none"}
	case 1:
		a.SearXNG = SearXNGChoice{Mode: "managed"}
	default:
		a.SearXNG = SearXNGChoice{Mode: "external", URL: "http://127.0.0.1:18080"}
	}
	for _, id := range []string{"claude", "codex"} {
		if rng.Intn(2) == 0 {
			a.Clients = append(a.Clients, id)
		}
	}
	for _, id := range a.Providers {
		switch id {
		case "context7":
			a.Credentials[id] = []string{"env", "skip"}[rng.Intn(2)]
		case "github-search":
			a.Credentials[id] = []string{"env", "gh", "skip"}[rng.Intn(3)]
		}
	}
	return a.Normalize()
}

func TestApply_PropertyApplyTwiceEqualsApplyOnce(t *testing.T) {
	rng := rand.New(rand.NewSource(20261017))
	for range 16 {
		a := hRandomAnswers(rng)
		f := hNewFixture(t)
		hFullEnvironment(f)

		hMustApply(t, f, a, ApplyOptions{})
		once := hContents(hSnapshot(t, f.Dirs()...))
		second := hMustApply(t, f, a, ApplyOptions{})

		require.Equal(t, once, hContents(hSnapshot(t, f.Dirs()...)), "answers %+v", a)
		require.Empty(t, second.Changed, "answers %+v", a)
		want := append([]string(nil), a.Providers...)
		if a.SearXNG.Mode != "none" {
			want = append(want, "searxng")
		}
		got := hLoadResearch(t, f.ConfigPath()).Providers
		require.ElementsMatch(t, want, got, "exactly the selection plus the service is enabled")
	}
}

func TestApply_PropertyPromptPathEqualsAnswersPath(t *testing.T) {
	rng := rand.New(rand.NewSource(20261018))
	for range 16 {
		a := hRandomAnswers(rng)
		byAnswers := hNewFixture(t)
		hFullEnvironment(byAnswers)
		byPrompt := hNewFixture(t)
		hFullEnvironment(byPrompt)
		byPrompt.In = strings.NewReader(hPromptInput(a))

		hMustApply(t, byAnswers, a, ApplyOptions{})
		asked, err := Prompt(byPrompt.Env())
		require.NoError(t, err, "answers %+v", a)
		hMustApply(t, byPrompt, asked, ApplyOptions{})

		require.Equal(t, hContents(hSnapshot(t, byAnswers.Dirs()...)), hContents(hSnapshot(t, byPrompt.Dirs()...)), "answers %+v", a)
		require.Equal(t, byAnswers.Keys.Sets(), byPrompt.Keys.Sets(), "answers %+v", a)
	}
}

func TestApply_RerunWithSameChoicesChangesNoFile(t *testing.T) {
	f := hNewFixture(t)
	hFullEnvironment(f)
	first := hMustApply(t, f, hFullAnswers(), ApplyOptions{})
	require.NotEmpty(t, first.Changed)
	before := hContents(hSnapshot(t, f.Dirs()...))

	second := hMustApply(t, f, hFullAnswers(), ApplyOptions{})

	assert.Equal(t, before, hContents(hSnapshot(t, f.Dirs()...)))
	assert.Empty(t, second.Changed)
}

func TestApply_RerunKeepsModificationTimes(t *testing.T) {
	f := hNewFixture(t)
	hFullEnvironment(f)
	hMustApply(t, f, hFullAnswers(), ApplyOptions{})
	hAgeFiles(t, f.Dirs()...)
	before := hSnapshot(t, f.Dirs()...)

	hMustApply(t, f, hFullAnswers(), ApplyOptions{})

	assert.Equal(t, before, hSnapshot(t, f.Dirs()...), "no file was rewritten, so no modification time moved")
	_, err := os.Stat(filepath.Join(f.CodexDir, "config.toml"+BackupSuffix))
	assert.True(t, os.IsNotExist(err), "an unchanged Codex config gets no backup")
}

func TestApply_RemovedProviderDisabledInConfigKeychainEntryKept(t *testing.T) {
	f := hNewFixture(t)
	hFullEnvironment(f)
	first := hAnswers([]string{"arxiv", "context7"}, "claude")
	first.Credentials = map[string]string{"context7": "env"}
	hMustApply(t, f, first, ApplyOptions{})
	require.True(t, f.Keys.Has("clodus", "context7-api-key"))

	hMustApply(t, f, hAnswers([]string{"arxiv"}, "claude"), ApplyOptions{})

	settings := hLoadResearch(t, f.ConfigPath())
	assert.Equal(t, []string{"arxiv"}, settings.Providers)
	assert.NotContains(t, settings.Limits, "context7")
	for class, ids := range settings.Order {
		assert.NotContains(t, ids, "context7", class)
	}
	assert.True(t, f.Keys.Has("clodus", "context7-api-key"), "the keychain entry is kept")
	assert.Empty(t, f.Keys.Deletes())
}

func TestApply_PurgeCredentialsDeletesEntriesOfRemovedProviders(t *testing.T) {
	f := hNewFixture(t)
	hFullEnvironment(f)
	first := hAnswers([]string{"arxiv", "context7", "github-search"})
	first.Credentials = map[string]string{"context7": "env", "github-search": "gh"}
	hMustApply(t, f, first, ApplyOptions{})
	require.True(t, f.Keys.Has("clodus", "context7-api-key"))
	require.True(t, f.Keys.Has("clodus", "github-token"))

	hMustApply(t, f, hAnswers([]string{"arxiv"}), ApplyOptions{PurgeCredentials: true})

	assert.ElementsMatch(t, []string{"clodus/context7-api-key", "clodus/github-token"}, f.Keys.Deletes())
	assert.False(t, f.Keys.Has("clodus", "context7-api-key"))
	assert.False(t, f.Keys.Has("clodus", "github-token"))
}

func TestApply_PurgeCredentialsKeepsEntriesOfSelectedProviders(t *testing.T) {
	f := hNewFixture(t)
	hFullEnvironment(f)
	first := hAnswers([]string{"context7", "github-search"})
	first.Credentials = map[string]string{"context7": "env", "github-search": "skip"}
	hMustApply(t, f, first, ApplyOptions{})
	f.Keys.Put("clodus", "github-token", "pre-existing-token")
	second := hAnswers([]string{"context7"})
	second.Credentials = map[string]string{"context7": "skip"}

	hMustApply(t, f, second, ApplyOptions{PurgeCredentials: true})

	assert.Equal(t, []string{"clodus/github-token"}, f.Keys.Deletes())
	assert.True(t, f.Keys.Has("clodus", "context7-api-key"), "a selected provider keeps its entry")
}

func TestApply_PurgeCredentialsIgnoresProvidersNotRemovedByThisRun(t *testing.T) {
	f := hNewFixture(t)
	f.Keys.Put("clodus", "context7-api-key", "kept-1")
	f.Keys.Put("clodus", "github-token", "kept-2")
	a := hAnswers([]string{"arxiv"})
	hMustApply(t, f, a, ApplyOptions{})

	hMustApply(t, f, a, ApplyOptions{PurgeCredentials: true})

	assert.Empty(t, f.Keys.Deletes())
	assert.True(t, f.Keys.Has("clodus", "context7-api-key"))
	assert.True(t, f.Keys.Has("clodus", "github-token"))
}

func TestApply_NonInteractiveKeyComesFromProcessEnvironment(t *testing.T) {
	t.Setenv("CLODUS_CONTEXT7_API_KEY", "real-process-env-canary")
	tests := []struct {
		name        string
		credentials map[string]string
	}{
		{"explicit env", map[string]string{"context7": "env"}},
		{"default is env", nil},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := hNewFixture(t)
			f.EnvVars["CLODUS_CONTEXT7_API_KEY"] = "ctx7-from-the-setup-environment"
			a := hAnswers([]string{"context7"})
			a.Credentials = tc.credentials

			hMustApply(t, f, a, ApplyOptions{})

			assert.Equal(t, []string{"clodus/context7-api-key"}, f.Keys.Sets())
			assert.Equal(t, "ctx7-from-the-setup-environment", f.Keys.Value("clodus", "context7-api-key"))
		})
	}
}

func TestApply_SkipStoresNoKey(t *testing.T) {
	f := hNewFixture(t)
	f.EnvVars["CLODUS_CONTEXT7_API_KEY"] = "ctx7-present-but-skipped"
	a := hAnswers([]string{"context7"})
	a.Credentials = map[string]string{"context7": "skip"}

	hMustApply(t, f, a, ApplyOptions{})

	assert.Empty(t, f.Keys.Sets())
	assert.Equal(t, []string{"context7"}, hLoadResearch(t, f.ConfigPath()).Providers)
}

func TestApply_PromptedKeyIsStoredInKeychain(t *testing.T) {
	f := hNewFixture(t)
	a := hAnswers([]string{"context7"})
	a.Credentials = map[string]string{"context7": "prompt"}
	a.Keys = map[string]string{"context7": "ctx7-typed-in-the-prompt"}

	hMustApply(t, f, a, ApplyOptions{})

	assert.Equal(t, "ctx7-typed-in-the-prompt", f.Keys.Value("clodus", "context7-api-key"))
	assert.Empty(t, hFilesContaining(t, "ctx7-typed-in-the-prompt", f.Dirs()...))
}

func TestApply_GitHubTokenFromGhIsStored(t *testing.T) {
	f := hNewFixture(t)
	a := hAnswers([]string{"github-search"})
	a.Credentials = map[string]string{"github-search": "gh"}

	hMustApply(t, f, a, ApplyOptions{})

	assert.Equal(t, "gh-token-from-cli", f.Keys.Value("clodus", "github-token"))
}

func TestApply_KeychainUnavailablePrintsVariableAndContinues(t *testing.T) {
	f := hNewFixture(t)
	f.Keys.SetFn = func(string, string, string) error { return secrets.ErrKeychainUnavailable }
	f.EnvVars["CLODUS_CONTEXT7_API_KEY"] = "ctx7-keychain-down-value"
	a := hAnswers([]string{"context7", "arxiv"})
	a.Credentials = map[string]string{"context7": "env"}

	hMustApply(t, f, a, ApplyOptions{})

	assert.Contains(t, f.Output(), "CLODUS_CONTEXT7_API_KEY")
	assert.NotContains(t, f.Output(), "ctx7-keychain-down-value")
	assert.Equal(t, []string{"arxiv", "context7"}, hLoadResearch(t, f.ConfigPath()).Providers)
}

func TestApply_PropertyKeyNeverInFilesOutputOrErrors(t *testing.T) {
	rng := rand.New(rand.NewSource(20261019))
	for i := range 10 {
		key := hRandomKey(rng)
		token := hRandomKey(rng)
		f := hNewFixture(t)
		home := t.TempDir()
		t.Setenv("HOME", home)
		f.EnvVars["CLODUS_CONTEXT7_API_KEY"] = key
		f.Runner.Handler = func(c hRunCall) ([]byte, error) {
			if c.Name == "gh" {
				return []byte(token + "\n"), nil
			}
			return []byte("ok\n"), nil
		}
		if i%2 == 1 {
			f.Keys.SetFn = func(_, _, value string) error { return fmt.Errorf("keychain refused %q", value) }
		}
		a := hFullAnswers()
		a.Keys = map[string]string{}

		_, err := Apply(context.Background(), f.Env(), a, ApplyOptions{})

		out := f.Output()
		if err != nil {
			out += err.Error()
		}
		require.NoError(t, err)
		for _, secret := range []string{key, strings.TrimSpace(token)} {
			require.Empty(t, hFilesContaining(t, secret, f.Root, f.CodexDir, f.Source, home), "a file holds a key")
			require.NotContains(t, out, secret)
			require.NotContains(t, out, fmt.Sprintf("%q", secret))
		}
	}
}

func TestApply_ClientNotInstalledWarnsAndSkips(t *testing.T) {
	f := hNewFixture(t)
	f.Path.Remove("codex")

	res, err := Apply(context.Background(), f.Env(), hAnswers([]string{"arxiv"}, "claude", "codex"), ApplyOptions{})

	require.NoError(t, err, "a missing client is a warning, not a failure")
	require.Len(t, res.Warnings, 1)
	assert.Contains(t, strings.ToLower(res.Warnings[0]), "codex")
	assert.Contains(t, f.Output(), res.Warnings[0])
	assert.FileExists(t, filepath.Join(f.Root, ".mcp.json"), "the installed client is still registered")
	assert.FileExists(t, filepath.Join(f.Root, ".claude", "agents", "researcher.md"))
}

func TestApply_ClientNotInstalledWritesNoFileOfThatClient(t *testing.T) {
	tests := []struct {
		name    string
		missing string
		absent  func(f *hFixture) []string
	}{
		{"codex missing", "codex", func(f *hFixture) []string {
			return []string{filepath.Join(f.CodexDir, "config.toml"), filepath.Join(f.Root, ".codex")}
		}},
		{"claude missing", "claude", func(f *hFixture) []string {
			return []string{filepath.Join(f.Root, ".mcp.json"), filepath.Join(f.Root, ".claude")}
		}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := hNewFixture(t)
			f.Path.Remove(tc.missing)

			res, err := Apply(context.Background(), f.Env(), hAnswers([]string{"arxiv"}, "claude", "codex"), ApplyOptions{})

			require.NoError(t, err)
			require.NotEmpty(t, res.Warnings)
			for _, p := range tc.absent(f) {
				_, serr := os.Stat(p)
				assert.True(t, os.IsNotExist(serr), "%s must not exist", p)
			}
			entries, rerr := os.ReadDir(f.CodexDir)
			require.NoError(t, rerr)
			if tc.missing == "codex" {
				assert.Empty(t, entries)
			}
		})
	}
}

func TestDetectClients_UsesLookPath(t *testing.T) {
	f := hNewFixture(t)
	f.Path.Remove("codex")

	got := DetectClients(f.Env())

	assert.Equal(t, map[agentdef.Client]bool{agentdef.ClientClaude: true, agentdef.ClientCodex: false}, got)
	assert.ElementsMatch(t, []string{"claude", "codex"}, f.Path.Queried())
}
