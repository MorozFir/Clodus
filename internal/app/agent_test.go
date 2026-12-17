package app_test

import (
	"os"
	"path/filepath"
	"regexp"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/cli"
)

// EN: agentRoot writes a minimal agent "demo" under a temporary root and returns the root.
// RU: agentRoot записывает минимального агента "demo" под временный корень и возвращает корень.
func agentRoot(t *testing.T) string {
	t.Helper()
	root := t.TempDir()
	dir := filepath.Join(root, "agents", "demo")
	require.NoError(t, os.MkdirAll(dir, 0o755))
	yamlText := "name: demo\ndescription: Demo agent.\nclients: [claude, codex]\ntools: [research_fetch]\n" +
		"capabilities:\n  claude:\n    file_read: Read\n  codex:\n    file_read: sed -n\n"
	require.NoError(t, os.WriteFile(filepath.Join(dir, "agent.yaml"), []byte(yamlText), 0o644))
	require.NoError(t, os.WriteFile(filepath.Join(dir, "prompt.md"), []byte("## Role\n\nRead with {{cap:file_read}}.\n"), 0o644))
	return root
}

func TestRun_AgentCommandListedInHelp(t *testing.T) {
	code, stdout, _ := run(t, []string{"--help"})

	assert.Equal(t, cli.ExitOK, code)
	assert.Regexp(t, regexp.MustCompile(`(?m)^\s+agent\s`), stdout)
}

func TestRun_AgentRenderThenCheckThroughApp(t *testing.T) {
	root := agentRoot(t)

	code, _, stderr := run(t, []string{"agent", "render", "demo", "--root", root})
	require.Equal(t, cli.ExitOK, code, stderr)
	claude := filepath.Join(root, ".claude", "agents", "demo.md")
	require.FileExists(t, claude)
	require.FileExists(t, filepath.Join(root, ".codex", "demo", "SKILL.md"))

	code, _, stderr = run(t, []string{"agent", "check", "--root", root})
	assert.Equal(t, cli.ExitOK, code, stderr)

	require.NoError(t, os.WriteFile(claude, []byte("edited\n"), 0o644))
	code, stdout, stderr := run(t, []string{"agent", "check", "demo", "--root", root})
	assert.Equal(t, cli.ExitError, code)
	assert.Contains(t, stdout+stderr, ".claude/agents/demo.md")
}

func TestRun_AgentRenderRejectsUnsafeNameThroughApp(t *testing.T) {
	root := agentRoot(t)
	code, _, stderr := run(t, []string{"agent", "render", "demo", "--root", root})
	require.Equal(t, cli.ExitOK, code, stderr)
	require.NoError(t, os.RemoveAll(filepath.Join(root, ".claude")))
	require.NoError(t, os.RemoveAll(filepath.Join(root, ".codex")))

	code, _, _ = run(t, []string{"agent", "render", "../demo", "--root", root})

	assert.NotEqual(t, cli.ExitOK, code)
	assert.NoDirExists(t, filepath.Join(root, ".claude"))
	assert.NoDirExists(t, filepath.Join(root, ".codex"))
}
