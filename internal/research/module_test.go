package research_test

import (
	"context"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"testing"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/config"
	"github.com/MorozFir/clodus/internal/mcp"
	"github.com/MorozFir/clodus/internal/research"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
	"github.com/MorozFir/clodus/internal/secrets"
	"github.com/MorozFir/clodus/internal/state"
)

// EN: graph composes the modules that research.Module depends on, without the app package (which will include research itself).
// RU: graph собирает модули, от которых зависит research.Module, без пакета app (который сам включит research).
func graph(extra ...fx.Option) []fx.Option {
	return append([]fx.Option{
		fx.NopLogger,
		fx.Provide(func() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }),
		config.Module, secrets.Module, audit.Module, state.Module, mcp.Module, cli.Module,
		research.Module,
	}, extra...)
}

func inTempDir(t *testing.T, configYAML string) {
	t.Helper()
	dir := t.TempDir()
	if configYAML != "" {
		path := filepath.Join(dir, ".clodus", "config.yaml")
		require.NoError(t, os.MkdirAll(filepath.Dir(path), 0o700))
		require.NoError(t, os.WriteFile(path, []byte(configYAML), 0o600))
	}
	t.Chdir(dir)
}

func start(t *testing.T, app *fx.App) {
	t.Helper()
	require.NoError(t, app.Err())
	require.NoError(t, app.Start(context.Background()))
	t.Cleanup(func() { _ = app.Stop(context.Background()) })
}

func TestModule_GraphValidates(t *testing.T) {
	err := fx.ValidateApp(graph(fx.Invoke(func(
		rconfig.Settings, *provider.Registry, *router.Router, *fetch.Fetcher, *fetch.Log, *tools.Service, *cobra.Command,
	) {
	}))...)

	assert.NoError(t, err)
}

func TestModule_SettingsFromConfigFile(t *testing.T) {
	inTempDir(t, "research:\n  providers: [fake]\n  order:\n    web: [fake]\n  timeout_seconds: 9\n  fetch:\n    max_bytes: 4096\n")
	var settings rconfig.Settings

	start(t, fx.New(graph(fx.Populate(&settings))...))

	assert.Equal(t, []string{"fake"}, settings.Providers)
	assert.Equal(t, map[string][]string{"web": {"fake"}}, settings.Order)
	assert.Equal(t, 9, settings.TimeoutSeconds)
	assert.Equal(t, 4096, settings.Fetch.MaxBytes)
	assert.Equal(t, 5, settings.Fetch.MaxRedirects, "unset keys keep their defaults")
}

func TestModule_UnknownConfigKeyRejected(t *testing.T) {
	inTempDir(t, "research:\n  bogus: 1\n")
	var settings rconfig.Settings

	app := fx.New(graph(fx.Populate(&settings))...)

	require.ErrorIs(t, app.Err(), config.ErrUnknownKey)
	assert.Contains(t, app.Err().Error(), "research.bogus")
}

// EN: moduleDeps are the values the wiring test inspects.
// RU: moduleDeps - значения, которые проверяет тест сборки.
type moduleDeps struct {
	fx.In

	Registry *provider.Registry
	Store    *state.Store
	Root     *cobra.Command
	Tools    []mcp.Tool `group:"clodus.mcp.tools"`
}

func TestModule_RegistersProvidersToolsCommandsAndMigration(t *testing.T) {
	inTempDir(t, "research:\n  providers: [fake]\n")
	var in moduleDeps

	start(t, fx.New(graph(
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("fake", provider.ClassWeb) }),
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("other", provider.ClassWeb) }),
		fx.Invoke(func(d moduleDeps) { in = d }),
	)...))

	entries := map[string]provider.Entry{}
	for _, e := range in.Registry.List() {
		entries[e.Descriptor.ID] = e
	}
	require.Contains(t, entries, "fake")
	assert.True(t, entries["fake"].Enabled)
	assert.Equal(t, provider.ReasonNotSelected, entries["other"].Reason)

	names := make([]string, 0, len(in.Tools))
	for _, tool := range in.Tools {
		names = append(names, tool.Name)
		assert.Equal(t, tool.Name == "research_save_report", tool.Write, "%s: only research_save_report writes outside the local cache", tool.Name)
	}
	assert.Subset(t, names, []string{
		"research_web_search", "research_docs_search", "research_code_search", "research_paper_search", "research_fetch",
		"research_validate_report", "research_save_report",
	})

	command, _, err := in.Root.Find([]string{"research"})
	require.NoError(t, err)
	assert.Equal(t, "research", command.Name())
	assert.Equal(t, "research", command.GroupID)

	applied, err := in.Store.Applied(context.Background(), "research_fetch")
	require.NoError(t, err)
	assert.NotEmpty(t, applied)
	var table string
	require.NoError(t, in.Store.DB().QueryRowContext(context.Background(),
		"SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'fetch_log'").Scan(&table))
	assert.Equal(t, "fetch_log", table)
}

func TestModule_CredentialsResolveThroughTheSecretsModule(t *testing.T) {
	inTempDir(t, "research:\n  providers: [keyed]\n")
	t.Setenv(secrets.EnvName("research-test-key"), "value-from-environment")
	var registry *provider.Registry

	start(t, fx.New(graph(
		provider.AsProvider(func() *testutil.Fake {
			return testutil.NewFake("keyed", provider.ClassWeb).Describe(func(d *provider.Descriptor) {
				d.RequiresCredential = true
				d.Credential = "research-test-key"
			})
		}),
		fx.Populate(&registry),
	)...))

	// EN: The registry also holds the free providers; select the entry by descriptor id.
	// RU: В реестре есть и бесплатные провайдеры; запись выбирается по id дескриптора.
	var keyed *provider.Entry
	entries := registry.List()
	for i := range entries {
		if entries[i].Descriptor.ID == "keyed" {
			keyed = &entries[i]
		}
	}
	require.NotNil(t, keyed, "the keyed provider is registered")
	assert.True(t, keyed.Enabled, "the credential is found in the environment: %q", keyed.Reason)
	assert.Equal(t, []string{"keyed"}, testutil.IDs(registry.Enabled(provider.ClassWeb)))
}

// EN: commandDeps collects the registered commands.
// RU: commandDeps собирает зарегистрированные команды.
type commandDeps struct {
	fx.In

	Commands []cli.Command `group:"clodus.commands"`
}

func TestModule_CLIGroupIsResearch(t *testing.T) {
	inTempDir(t, "")
	var params commandDeps

	start(t, fx.New(graph(fx.Invoke(func(d commandDeps) { params = d }))...))

	var found *cli.Command
	for i := range params.Commands {
		if params.Commands[i].Cmd.Name() == "research" {
			found = &params.Commands[i]
		}
	}
	require.NotNil(t, found, "the research command is registered")
	assert.Equal(t, "research", found.Group)
	names := []string{}
	for _, sub := range found.Cmd.Commands() {
		names = append(names, sub.Name())
	}
	assert.ElementsMatch(t, []string{"web-search", "docs-search", "code-search", "paper-search", "fetch", "validate", "save", "usage"}, names)
}

func TestModule_IncludesGuard(t *testing.T) {
	inTempDir(t, "research:\n  providers: [fake]\nsecurity:\n  local_only: true\n")
	var g *guard.Guard
	var fg tools.FetchGuard
	var guardSettings guard.Settings

	start(t, fx.New(graph(
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("fake", provider.ClassWeb) }),
		fx.Populate(&g, &fg, &guardSettings),
	)...))

	require.NotNil(t, g, "research.Module includes the guard module")
	require.NotNil(t, fg, "the guard is provided as the fetch guard of the tools service")
	assert.True(t, guardSettings.LocalOnly, "the security section reaches the guard")
	err := fg.CheckFetch(context.Background(), "https://example.test/page")
	require.Error(t, err)
	assert.Contains(t, err.Error(), "local-only")
}
