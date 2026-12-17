package agentdef_test

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/agentdef"
	"github.com/MorozFir/clodus/internal/cli"
)

// EN: runAgent executes `clodus agent <args>` and returns the captured streams and the error.
// RU: runAgent выполняет `clodus agent <args>` и возвращает перехваченные потоки и ошибку.
func runAgent(t *testing.T, args ...string) (stdout, stderr string, err error) {
	t.Helper()
	command := agentdef.NewAgentCommand()
	require.NotNil(t, command.Cmd, "the agent command is not implemented yet")
	root := &cobra.Command{Use: "clodus", SilenceUsage: true, SilenceErrors: true}
	root.AddCommand(command.Cmd)
	var out, errOut bytes.Buffer
	root.SetOut(&out)
	root.SetErr(&errOut)
	root.SetArgs(append([]string{"agent"}, args...))
	err = root.Execute()
	return out.String(), errOut.String(), err
}

func TestAgentRenderWritesBothForms(t *testing.T) {
	root := copyFixture(t)
	require.NotNil(t, agentdef.NewAgentCommand().Cmd)
	require.Equal(t, "true", agentdef.NewAgentCommand().Cmd.Annotations[cli.AnnotationNoStorage])
	def, err := agentdef.Load(filepath.Join(root, "agents", "demo"))
	require.NoError(t, err)

	_, _, err = runAgent(t, "render", "demo", "--root", root)

	require.NoError(t, err)
	for _, c := range []agentdef.Client{agentdef.ClientClaude, agentdef.ClientCodex} {
		want := renderOne(t, def, c)
		got, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(want.Path)))
		require.NoError(t, err, want.Path)
		require.Equal(t, want.Content, got, want.Path)
	}
}

func TestAgentRenderRejectsUnsafeName(t *testing.T) {
	root := copyFixture(t)

	for _, name := range []string{"../demo", "demo/../demo", "Demo", ""} {
		_, _, err := runAgent(t, "render", name, "--root", root)

		require.Error(t, err, name)
		require.NotErrorIs(t, err, agentdef.ErrNotImplemented, name)
	}
	require.NoDirExists(t, filepath.Join(root, ".claude"))
	require.NoDirExists(t, filepath.Join(root, ".codex"))
}

func TestAgentCheckExitsNonZeroNamingFile(t *testing.T) {
	root := copyFixture(t)
	_, _, err := runAgent(t, "render", "demo", "--root", root)
	require.NoError(t, err)

	_, _, err = runAgent(t, "check", "demo", "--root", root)
	require.NoError(t, err, "fresh render must pass the check")
	_, _, err = runAgent(t, "check", "--root", root)
	require.NoError(t, err, "check without a name covers every agent")

	require.NoError(t, os.WriteFile(filepath.Join(root, ".claude", "agents", "demo.md"), []byte("edited\n"), 0o644))
	stdout, stderr, err := runAgent(t, "check", "demo", "--root", root)

	require.Error(t, err)
	require.NotErrorIs(t, err, agentdef.ErrNotImplemented)
	all := stdout + stderr + err.Error()
	require.Contains(t, all, ".claude/agents/demo.md")
	require.NotContains(t, all, ".codex/demo/SKILL.md")
}
