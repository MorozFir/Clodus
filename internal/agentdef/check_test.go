package agentdef_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/agentdef"
)

// EN: writeRendered writes the rendered files of every client of the definition under root.
// RU: writeRendered записывает отображенные файлы каждого клиента определения под root.
func writeRendered(t *testing.T, root string, def *agentdef.Definition) []string {
	t.Helper()
	var paths []string
	for _, c := range def.Clients {
		files, err := agentdef.Render(def, c)
		require.NoError(t, err)
		for _, f := range files {
			full := filepath.Join(root, filepath.FromSlash(f.Path))
			require.NoError(t, os.MkdirAll(filepath.Dir(full), 0o755))
			require.NoError(t, os.WriteFile(full, f.Content, 0o644))
			paths = append(paths, f.Path)
		}
	}
	require.NotEmpty(t, paths)
	return paths
}

func TestCheckDetectsHandEdit(t *testing.T) {
	root := copyFixture(t)
	def, err := agentdef.Load(filepath.Join(root, "agents", "demo"))
	require.NoError(t, err)
	writeRendered(t, root, def)
	edited := filepath.Join(root, ".claude", "agents", "demo.md")
	f, err := os.OpenFile(edited, os.O_APPEND|os.O_WRONLY, 0o644)
	require.NoError(t, err)
	_, err = f.WriteString("hand edit\n")
	require.NoError(t, err)
	require.NoError(t, f.Close())

	drift, err := agentdef.Check(root, def)

	require.NoError(t, err)
	require.Equal(t, []string{".claude/agents/demo.md"}, drift)
}

func TestCheckDetectsMissingFile(t *testing.T) {
	root := copyFixture(t)
	def, err := agentdef.Load(filepath.Join(root, "agents", "demo"))
	require.NoError(t, err)
	writeRendered(t, root, def)
	require.NoError(t, os.Remove(filepath.Join(root, ".codex", "demo", "SKILL.md")))

	drift, err := agentdef.Check(root, def)

	require.NoError(t, err)
	require.Equal(t, []string{".codex/demo/SKILL.md"}, drift)
}

func TestCheckPassesOnFreshRender(t *testing.T) {
	root := copyFixture(t)
	def, err := agentdef.Load(filepath.Join(root, "agents", "demo"))
	require.NoError(t, err)
	writeRendered(t, root, def)

	drift, err := agentdef.Check(root, def)

	require.NoError(t, err)
	require.Empty(t, drift)
}

func TestCommittedFormsMatchCanonicalDefinition(t *testing.T) {
	def := loadCanonical(t)

	drift, err := agentdef.Check(repoRoot(t), def)

	require.NoError(t, err)
	require.Empty(t, drift, "committed rendered files differ from the canonical definition; run `clodus agent render researcher`")
}
