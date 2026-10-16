package agentdef_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/agentdef"
)

// EN: requireNotClean asserts that Check does not report the path as clean: it either names it as drift or fails
// EN: with a real error; the sentinel and a clean result both fail the test.
// RU: requireNotClean проверяет, что Check не считает путь чистым: он либо называет его как расхождение, либо
// RU: возвращает настоящую ошибку; sentinel и чистый результат проваливают тест.
func requireNotClean(t *testing.T, drift []string, err error, path string) {
	t.Helper()
	if err != nil {
		require.NotErrorIs(t, err, agentdef.ErrNotImplemented, "the behavior is not implemented yet")
		return
	}
	require.Contains(t, drift, path)
}

func TestCheckReportsEveryMissingFileSorted(t *testing.T) {
	root := copyFixture(t)
	def, err := agentdef.Load(filepath.Join(root, "agents", "demo"))
	require.NoError(t, err)

	drift, err := agentdef.Check(root, def)

	require.NoError(t, err)
	require.Equal(t, []string{".claude/agents/demo.md", ".codex/demo/SKILL.md"}, drift)
}

func TestCheckDoesNotFollowSymlinkedFile(t *testing.T) {
	root := copyFixture(t)
	def, err := agentdef.Load(filepath.Join(root, "agents", "demo"))
	require.NoError(t, err)
	paths := writeRendered(t, root, def)
	require.Contains(t, paths, ".claude/agents/demo.md")
	target := filepath.Join(root, ".claude", "agents", "demo.md")
	data, err := os.ReadFile(target)
	require.NoError(t, err)
	outside := filepath.Join(t.TempDir(), "copy.md")
	require.NoError(t, os.WriteFile(outside, data, 0o644))
	require.NoError(t, os.Remove(target))
	require.NoError(t, os.Symlink(outside, target))

	drift, err := agentdef.Check(root, def)

	requireNotClean(t, drift, err, ".claude/agents/demo.md")
}

func TestCheckHandlesUnreadableTarget(t *testing.T) {
	root := copyFixture(t)
	def, err := agentdef.Load(filepath.Join(root, "agents", "demo"))
	require.NoError(t, err)
	writeRendered(t, root, def)
	target := filepath.Join(root, ".codex", "demo", "SKILL.md")
	require.NoError(t, os.Remove(target))
	require.NoError(t, os.Mkdir(target, 0o755))

	drift, err := agentdef.Check(root, def)

	requireNotClean(t, drift, err, ".codex/demo/SKILL.md")
}

func TestCheckRejectsUnsafeDefinitionName(t *testing.T) {
	root := copyFixture(t)
	def := validDef()
	def.Name = "../evil"

	drift, err := agentdef.Check(root, def)

	require.Error(t, err)
	require.NotErrorIs(t, err, agentdef.ErrNotImplemented, "the behavior is not implemented yet")
	require.Empty(t, drift)
}
