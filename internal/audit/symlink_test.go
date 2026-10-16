package audit_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/audit"
)

// EN: Open must refuse a symlinked audit.log and leave the link target untouched.
// RU: Open должен отказать для audit.log-символической ссылки и не менять цель ссылки.
func TestOpen_SymlinkedLogIsRefusedAndTargetUntouched(t *testing.T) {
	root := t.TempDir()
	target := filepath.Join(root, "victim.txt")
	require.NoError(t, os.WriteFile(target, []byte("keep\n"), 0o644)) //nolint:gosec // G306: the test needs a world-readable target.
	require.NoError(t, os.Chmod(target, 0o644))                       //nolint:gosec // G302: defeats the umask to get a known mode.
	dir := filepath.Join(root, ".clodus")
	require.NoError(t, os.MkdirAll(dir, 0o700))
	link := filepath.Join(dir, "audit.log")
	require.NoError(t, os.Symlink(target, link))

	l, err := audit.Open(dir)
	if l != nil {
		_ = l.Write(t.Context(), audit.Event{Tool: "t", Status: "ok"})
		_ = l.Close()
	}

	require.Error(t, err, "a symlinked audit log must be refused")
	assert.Contains(t, err.Error(), link)
	info, statErr := os.Stat(target)
	require.NoError(t, statErr)
	assert.Equal(t, os.FileMode(0o644), info.Mode().Perm(), "the target mode must stay unchanged")
	data, readErr := os.ReadFile(target)
	require.NoError(t, readErr)
	assert.Equal(t, "keep\n", string(data), "nothing may be written through the link")
}
