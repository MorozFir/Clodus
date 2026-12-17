package setup

import (
	"bytes"
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/cli"
)

// EN: hRunSetup runs `clodus setup` over the fakes of the fixture with the given input and arguments; the path flags
// EN: (--root, --source, --codex-config) are added, because the command takes them from its flags.
// RU: hRunSetup запускает `clodus setup` над заглушками окружения с указанными вводом и аргументами; флаги путей
// RU: (--root, --source, --codex-config) добавляются, потому что команда берет их из флагов.
func hRunSetup(t *testing.T, f *hFixture, in string, args ...string) (stdout, stderr string, err error) {
	t.Helper()
	return hRunSetupCounting(t, f, &hCountingReader{r: strings.NewReader(in)}, args...)
}

func hRunSetupCounting(t *testing.T, f *hFixture, in *hCountingReader, args ...string) (stdout, stderr string, err error) {
	t.Helper()
	newEnv := func(s Streams) Env {
		e := f.Env()
		e.Root, e.Source, e.CodexConfig = "", "", ""
		e.In, e.Out, e.Err = s.In, s.Out, s.Err
		return e
	}
	cmd := NewCommandWithEnv(newEnv).Cmd
	cmd.SilenceUsage = true
	cmd.SilenceErrors = true
	var out, errOut bytes.Buffer
	cmd.SetIn(in)
	cmd.SetOut(&out)
	cmd.SetErr(&errOut)
	full := append([]string{
		"--root", f.Root, "--source", f.Source, "--codex-config", filepath.Join(f.CodexDir, "config.toml"),
	}, args...)
	cmd.SetArgs(full)
	err = cmd.ExecuteContext(context.Background())
	return out.String(), errOut.String(), err
}

func hAnswersFile(t *testing.T, text string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "answers.yaml")
	require.NoError(t, os.WriteFile(path, []byte(text), 0o644))
	return path
}

func TestSetup_FlagsOverrideAnswersFile(t *testing.T) {
	f := hNewFixture(t)
	file := hAnswersFile(t, "version: 1\nsearxng:\n  mode: none\nproviders: [arxiv]\nclients: [claude]\n")

	_, _, err := hRunSetup(t, f, "", "--answers", file, "--yes",
		"--providers", "deepwiki,arxiv", "--clients", "codex", "--searxng", "http://127.0.0.1:18080")

	require.NoError(t, err)
	settings := hLoadResearch(t, f.ConfigPath())
	assert.Equal(t, []string{"arxiv", "deepwiki", "searxng"}, settings.Providers, "the providers flag wins over the file")
	assert.Equal(t, "http://127.0.0.1:18080", settings.SearXNG.BaseURL, "the searxng flag wins over the file")
	assert.FileExists(t, filepath.Join(f.Root, ".codex", "researcher", "SKILL.md"), "the clients flag wins over the file")
	_, serr := os.Stat(filepath.Join(f.Root, ".claude"))
	assert.True(t, os.IsNotExist(serr))
	assert.Empty(t, f.Runner.Calls(), "an existing instance is not started")
}

func TestSetup_AnswersFileAloneWithYesAppliesIt(t *testing.T) {
	f := hNewFixture(t)
	file := hAnswersFile(t, "version: 1\nproviders: [arxiv, deepwiki]\nclients: [claude]\n")

	_, _, err := hRunSetup(t, f, "", "--answers", file, "--yes")

	require.NoError(t, err)
	assert.Equal(t, []string{"arxiv", "deepwiki"}, hLoadResearch(t, f.ConfigPath()).Providers)
	assert.FileExists(t, filepath.Join(f.Root, ".mcp.json"))
}

func TestSetup_FlagsAloneWithYesNeedNoAnswersFile(t *testing.T) {
	f := hNewFixture(t)

	_, _, err := hRunSetup(t, f, "", "--yes", "--providers", "arxiv", "--clients", "claude", "--searxng", "none")

	require.NoError(t, err)
	assert.Equal(t, []string{"arxiv"}, hLoadResearch(t, f.ConfigPath()).Providers)
}

func TestSetup_YesWithoutAnswersIsUsageError(t *testing.T) {
	f := hNewFixture(t)
	before := hSnapshot(t, f.Dirs()...)
	in := &hCountingReader{r: strings.NewReader("none\narxiv\nclaude\n")}

	stdout, _, err := hRunSetupCounting(t, f, in, "--yes")

	hRequireFailure(t, err)
	assert.True(t, cli.IsUsage(err), "a usage error exits with code 2")
	assert.Equal(t, cli.ExitUsage, cli.ExitCode(err))
	assert.Zero(t, in.n, "no prompt is shown and no input is read")
	assert.Empty(t, stdout)
	assert.Equal(t, before, hSnapshot(t, f.Dirs()...))
}

func TestSetup_NonInteractiveMissingRequiredAnswerIsUsageError(t *testing.T) {
	tests := []struct {
		name string
		args func(t *testing.T) []string
		key  string
	}{
		{"file without clients", func(t *testing.T) []string {
			return []string{"--answers", hAnswersFile(t, "version: 1\nproviders: [arxiv]\n"), "--yes"}
		}, "clients"},
		{"file without providers", func(t *testing.T) []string {
			return []string{"--answers", hAnswersFile(t, "version: 1\nclients: [claude]\n"), "--yes"}
		}, "providers"},
		{"flags without clients", func(*testing.T) []string {
			return []string{"--yes", "--providers", "arxiv"}
		}, "clients"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := hNewFixture(t)
			before := hSnapshot(t, f.Dirs()...)
			in := &hCountingReader{r: strings.NewReader("none\narxiv\nclaude\n")}

			stdout, _, err := hRunSetupCounting(t, f, in, tc.args(t)...)

			hRequireFailure(t, err, tc.key)
			assert.True(t, cli.IsUsage(err))
			assert.Zero(t, in.n, "no question is asked")
			assert.Empty(t, stdout)
			assert.Equal(t, before, hSnapshot(t, f.Dirs()...))
		})
	}
}

func TestSetup_InvalidAnswersFileFailsWithoutWriting(t *testing.T) {
	f := hNewFixture(t)
	before := hSnapshot(t, f.Dirs()...)
	file := hAnswersFile(t, "version: 1\nproviders: [arxiv]\nclients: [claude]\ntoken: ghp_abcdefghijklmnopqrstuvwxyz0123456789\n")

	_, stderr, err := hRunSetup(t, f, "", "--answers", file, "--yes")

	hRequireFailure(t, err, "token")
	assert.NotContains(t, err.Error()+stderr, "ghp_abcdefghijklmnopqrstuvwxyz0123456789")
	assert.Equal(t, before, hSnapshot(t, f.Dirs()...))
}

func TestSetup_NoFlagsRunsTheInteractivePrompt(t *testing.T) {
	f := hNewFixture(t)

	stdout, _, err := hRunSetup(t, f, "none\narxiv,deepwiki\nclaude\n")

	require.NoError(t, err)
	assert.Equal(t, []string{"arxiv", "deepwiki"}, hLoadResearch(t, f.ConfigPath()).Providers)
	assert.FileExists(t, filepath.Join(f.Root, ".claude", "agents", "researcher.md"))
	assert.Contains(t, stdout, "arxiv", "the questions and the catalog lines are shown on stdout")
}

func TestSetup_PurgeCredentialsFlagDeletesEntriesOfRemovedProviders(t *testing.T) {
	f := hNewFixture(t)
	f.EnvVars["CLODUS_CONTEXT7_API_KEY"] = "ctx7-cli-purge-value"
	first := hAnswersFile(t, "version: 1\nproviders: [arxiv, context7]\ncredentials:\n  context7: env\nclients: []\n")
	_, _, err := hRunSetup(t, f, "", "--answers", first, "--yes")
	require.NoError(t, err)
	require.True(t, f.Keys.Has("clodus", "context7-api-key"))
	second := hAnswersFile(t, "version: 1\nproviders: [arxiv]\nclients: []\n")

	_, _, err = hRunSetup(t, f, "", "--answers", second, "--yes")
	require.NoError(t, err)
	assert.True(t, f.Keys.Has("clodus", "context7-api-key"), "kept without the flag")

	third := hAnswersFile(t, "version: 1\nproviders: [arxiv, context7]\ncredentials:\n  context7: env\nclients: []\n")
	_, _, err = hRunSetup(t, f, "", "--answers", third, "--yes")
	require.NoError(t, err)
	_, _, err = hRunSetup(t, f, "", "--answers", second, "--yes", "--purge-credentials")

	require.NoError(t, err)
	assert.False(t, f.Keys.Has("clodus", "context7-api-key"), "deleted with the flag")
}

func TestSetupCheck_ExitCodeZeroOnlyWhenAllOk(t *testing.T) {
	t.Run("all ok", func(t *testing.T) {
		f := hHealthyFixture(t)
		hAgeFiles(t, f.Dirs()...)
		before := hSnapshot(t, f.Dirs()...)

		_, _, err := hRunSetup(t, f, "", "--check", "--clients", "claude,codex")

		require.NoError(t, err)
		assert.Equal(t, before, hSnapshot(t, f.Dirs()...), "--check writes no file")
		assert.Empty(t, f.Runner.Calls(), "--check starts nothing")
	})
	t.Run("one component missing", func(t *testing.T) {
		f := hHealthyFixture(t)
		f.Path.Remove("codex")

		_, _, err := hRunSetup(t, f, "", "--check", "--clients", "claude,codex")

		hRequireFailure(t, err)
		assert.False(t, cli.IsUsage(err))
		assert.Equal(t, cli.ExitError, cli.ExitCode(err))
	})
}

func TestSetupCheck_JSONOutputOnStdout(t *testing.T) {
	t.Run("healthy", func(t *testing.T) {
		f := hHealthyFixture(t)

		stdout, stderr, err := hRunSetup(t, f, "", "--check", "--json", "--clients", "claude,codex")

		require.NoError(t, err)
		var report Report
		require.NoError(t, json.Unmarshal([]byte(stdout), &report), "stdout holds the JSON document and nothing else")
		assert.Equal(t, 1, report.Version)
		assert.True(t, report.OK)
		assert.Len(t, report.Components, 6)
		assert.NotContains(t, stderr, `"components"`)
		assert.NotContains(t, stdout, "ctx7-check-secret-4455")
	})
	t.Run("failing", func(t *testing.T) {
		f := hHealthyFixture(t)
		f.Path.Remove("clodus")

		stdout, _, err := hRunSetup(t, f, "", "--check", "--json", "--clients", "claude,codex")

		hRequireFailure(t, err)
		var report Report
		require.NoError(t, json.Unmarshal([]byte(stdout), &report), "the report is printed even when it is not ok")
		assert.False(t, report.OK)
		assert.Equal(t, "missing", report.Components[0].Status)
	})
}
