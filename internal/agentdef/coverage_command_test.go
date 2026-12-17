package agentdef_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/agentdef"
)

// EN: requireCommandFails asserts a real command failure that is not the sentinel.
// RU: requireCommandFails проверяет настоящий отказ команды, не являющийся sentinel.
func requireCommandFails(t *testing.T, err error) {
	t.Helper()
	require.Error(t, err)
	require.NotErrorIs(t, err, agentdef.ErrNotImplemented, "the behavior is not implemented yet")
}

// EN: requireNothingRendered asserts that no client output directory exists under root.
// RU: requireNothingRendered проверяет, что под root нет каталогов клиентских форм.
func requireNothingRendered(t *testing.T, root string) {
	t.Helper()
	require.NoDirExists(t, filepath.Join(root, ".claude"))
	require.NoDirExists(t, filepath.Join(root, ".codex"))
}

// EN: addAgent creates a second agent under root by copying the demo agent under another name.
// RU: addAgent создает второго агента под root, копируя агента demo под другим именем.
func addAgent(t *testing.T, root, name string) {
	t.Helper()
	src := filepath.Join(root, "agents", "demo")
	dst := filepath.Join(root, "agents", name)
	require.NoError(t, os.MkdirAll(dst, 0o755))
	yamlData, err := os.ReadFile(filepath.Join(src, "agent.yaml"))
	require.NoError(t, err)
	prompt, err := os.ReadFile(filepath.Join(src, "prompt.md"))
	require.NoError(t, err)
	renamed := strings.Replace(string(yamlData), "name: demo", "name: "+name, 1)
	require.NoError(t, os.WriteFile(filepath.Join(dst, "agent.yaml"), []byte(renamed), 0o644))
	require.NoError(t, os.WriteFile(filepath.Join(dst, "prompt.md"), prompt, 0o644))
}

func TestAgentRenderReportsWrittenPaths(t *testing.T) {
	root := copyFixture(t)

	stdout, _, err := runAgent(t, "render", "demo", "--root", root)

	require.NoError(t, err)
	require.Contains(t, stdout, ".claude/agents/demo.md")
	require.Contains(t, stdout, ".codex/demo/SKILL.md")
}

func TestAgentRenderDefaultsRootToWorkingDirectory(t *testing.T) {
	root := copyFixture(t)
	t.Chdir(root)

	_, _, err := runAgent(t, "render", "demo")

	require.NoError(t, err)
	require.FileExists(t, filepath.Join(root, ".claude", "agents", "demo.md"))
	require.FileExists(t, filepath.Join(root, ".codex", "demo", "SKILL.md"))
}

func TestAgentRenderRejectsBadInvocation(t *testing.T) {
	root := copyFixture(t)
	cases := map[string][]string{
		"no name":                 {"render", "--root", root},
		"two names":               {"render", "demo", "demo", "--root", root},
		"unknown flag":            {"render", "demo", "--bogus", "--root", root},
		"root flag without value": {"render", "demo", "--root"},
		"unknown subcommand":      {"publish", "demo", "--root", root},
	}
	for name, args := range cases {
		t.Run(name, func(t *testing.T) {
			_, _, err := runAgent(t, args...)

			requireCommandFails(t, err)
		})
	}
	requireNothingRendered(t, root)
}

func TestAgentRenderFailsWithoutWriting(t *testing.T) {
	cases := []struct {
		name  string
		setup func(t *testing.T, root string)
		args  func(root string) []string
	}{
		{"unknown agent", func(t *testing.T, root string) {}, func(root string) []string {
			return []string{"render", "ghost", "--root", root}
		}},
		{"agents directory absent", func(t *testing.T, root string) {
			require.NoError(t, os.RemoveAll(filepath.Join(root, "agents")))
		}, func(root string) []string { return []string{"render", "demo", "--root", root} }},
		{"prompt missing", func(t *testing.T, root string) {
			require.NoError(t, os.Remove(filepath.Join(root, "agents", "demo", "prompt.md")))
		}, func(root string) []string { return []string{"render", "demo", "--root", root} }},
		{"malformed agent yaml", func(t *testing.T, root string) {
			require.NoError(t, os.WriteFile(filepath.Join(root, "agents", "demo", "agent.yaml"), []byte("name: [oops\n"), 0o644))
		}, func(root string) []string { return []string{"render", "demo", "--root", root} }},
		{"unknown yaml key", func(t *testing.T, root string) {
			path := filepath.Join(root, "agents", "demo", "agent.yaml")
			data, err := os.ReadFile(path)
			require.NoError(t, err)
			require.NoError(t, os.WriteFile(path, append(data, []byte("extra: 1\n")...), 0o644))
		}, func(root string) []string { return []string{"render", "demo", "--root", root} }},
		{"unresolved placeholder", func(t *testing.T, root string) {
			path := filepath.Join(root, "agents", "demo", "prompt.md")
			data, err := os.ReadFile(path)
			require.NoError(t, err)
			require.NoError(t, os.WriteFile(path, append(data, []byte("\n{{tool:research_mindread}}\n")...), 0o644))
		}, func(root string) []string { return []string{"render", "demo", "--root", root} }},
		{"root does not exist", func(t *testing.T, root string) {}, func(root string) []string {
			return []string{"render", "demo", "--root", filepath.Join(root, "absent")}
		}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			root := copyFixture(t)
			tc.setup(t, root)

			_, _, err := runAgent(t, tc.args(root)...)

			requireCommandFails(t, err)
			requireNothingRendered(t, root)
			require.NoDirExists(t, filepath.Join(root, "absent"))
		})
	}
}

func TestAgentRenderRefusesSymlinkedOutputDirectory(t *testing.T) {
	root := copyFixture(t)
	outside := t.TempDir()
	require.NoError(t, os.Symlink(outside, filepath.Join(root, ".claude")))

	_, _, err := runAgent(t, "render", "demo", "--root", root)

	requireCommandFails(t, err)
	entries, readErr := os.ReadDir(outside)
	require.NoError(t, readErr)
	require.Empty(t, entries, "nothing may be written through a symlink that leaves the root")
}

func TestAgentRenderRefusesSymlinkedOutputFile(t *testing.T) {
	root := copyFixture(t)
	outside := t.TempDir()
	victim := filepath.Join(outside, "victim.txt")
	require.NoError(t, os.WriteFile(victim, []byte("keep\n"), 0o644))
	require.NoError(t, os.MkdirAll(filepath.Join(root, ".claude", "agents"), 0o755))
	require.NoError(t, os.Symlink(victim, filepath.Join(root, ".claude", "agents", "demo.md")))

	_, _, err := runAgent(t, "render", "demo", "--root", root)

	requireCommandFails(t, err)
	data, readErr := os.ReadFile(victim)
	require.NoError(t, readErr)
	require.Equal(t, "keep\n", string(data))
}

func TestAgentRenderFailsWhenTargetIsNotWritable(t *testing.T) {
	root := copyFixture(t)
	require.NoError(t, os.WriteFile(filepath.Join(root, ".claude"), []byte("not a directory\n"), 0o644))

	_, _, err := runAgent(t, "render", "demo", "--root", root)

	requireCommandFails(t, err)
	data, readErr := os.ReadFile(filepath.Join(root, ".claude"))
	require.NoError(t, readErr)
	require.Equal(t, "not a directory\n", string(data))
}

func TestAgentCheckNamesEveryDriftedPath(t *testing.T) {
	root := copyFixture(t)
	_, _, err := runAgent(t, "render", "demo", "--root", root)
	require.NoError(t, err)
	require.NoError(t, os.Remove(filepath.Join(root, ".claude", "agents", "demo.md")))
	require.NoError(t, os.Remove(filepath.Join(root, ".codex", "demo", "SKILL.md")))

	stdout, stderr, err := runAgent(t, "check", "demo", "--root", root)

	requireCommandFails(t, err)
	all := stdout + stderr + err.Error()
	require.Contains(t, all, ".claude/agents/demo.md")
	require.Contains(t, all, ".codex/demo/SKILL.md")
}

func TestAgentCheckWithoutNameCoversEveryAgent(t *testing.T) {
	root := copyFixture(t)
	addAgent(t, root, "other")
	for _, name := range []string{"demo", "other"} {
		_, _, err := runAgent(t, "render", name, "--root", root)
		require.NoError(t, err)
	}
	_, _, err := runAgent(t, "check", "--root", root)
	require.NoError(t, err)
	require.NoError(t, os.WriteFile(filepath.Join(root, ".codex", "other", "SKILL.md"), []byte("edited\n"), 0o644))

	stdout, stderr, err := runAgent(t, "check", "--root", root)

	requireCommandFails(t, err)
	all := stdout + stderr + err.Error()
	require.Contains(t, all, ".codex/other/SKILL.md")
	require.NotContains(t, all, "demo")
}

func TestAgentCheckWithoutAgentsDirectoryPasses(t *testing.T) {
	root := t.TempDir()

	_, _, err := runAgent(t, "check", "--root", root)

	require.NoError(t, err, "no agents means nothing can drift")
}

func TestAgentCheckFailsOnInvalidInput(t *testing.T) {
	cases := []struct {
		name  string
		setup func(t *testing.T, root string)
		args  func(root string) []string
	}{
		{"unknown agent", func(t *testing.T, root string) {}, func(root string) []string {
			return []string{"check", "ghost", "--root", root}
		}},
		{"unsafe name", func(t *testing.T, root string) {}, func(root string) []string {
			return []string{"check", "../demo", "--root", root}
		}},
		{"two names", func(t *testing.T, root string) {}, func(root string) []string {
			return []string{"check", "demo", "demo", "--root", root}
		}},
		{"malformed agent", func(t *testing.T, root string) {
			require.NoError(t, os.WriteFile(filepath.Join(root, "agents", "demo", "agent.yaml"), []byte("name: [oops\n"), 0o644))
		}, func(root string) []string { return []string{"check", "demo", "--root", root} }},
		{"malformed agent found by the full scan", func(t *testing.T, root string) {
			require.NoError(t, os.Remove(filepath.Join(root, "agents", "demo", "prompt.md")))
		}, func(root string) []string { return []string{"check", "--root", root} }},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			root := copyFixture(t)
			tc.setup(t, root)

			_, _, err := runAgent(t, tc.args(root)...)

			requireCommandFails(t, err)
		})
	}
}
