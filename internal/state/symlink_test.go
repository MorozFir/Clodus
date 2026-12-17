package state_test

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/state"
)

// EN: Open must refuse a symlinked state directory, name the path and create nothing in the link target.
// RU: Open должен отказать для каталога состояния-символической ссылки, назвать путь и ничего не создавать в цели ссылки.
func TestOpen_SymlinkedStateDirectoryIsRefusedAndTargetUntouched(t *testing.T) {
	root := t.TempDir()
	target := filepath.Join(root, "victim")
	require.NoError(t, os.MkdirAll(target, 0o700))
	link := filepath.Join(root, ".clodus")
	require.NoError(t, os.Symlink(target, link))
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	store, err := state.Open(ctx, link)
	if store != nil {
		_ = store.Close()
	}

	require.Error(t, err, "a symlinked state directory must be refused")
	assert.Contains(t, err.Error(), link)
	entries, readErr := os.ReadDir(target)
	require.NoError(t, readErr)
	assert.Empty(t, entries, "nothing may be created in the link target")
}

// EN: Open must refuse a symlinked state file, name the path and leave the link target unchanged.
// RU: Open должен отказать для файла состояния-символической ссылки, назвать путь и не менять цель ссылки.
func TestOpen_SymlinkedStateFileIsRefusedAndTargetUntouched(t *testing.T) {
	for _, name := range []string{"state.db", "state.lock", "state.db-wal", "state.db-shm"} {
		t.Run(name, func(t *testing.T) {
			root := t.TempDir()
			dir := filepath.Join(root, ".clodus")
			require.NoError(t, os.MkdirAll(dir, 0o700))
			target := filepath.Join(root, "victim.txt")
			require.NoError(t, os.WriteFile(target, []byte("keep\n"), 0o600))
			link := filepath.Join(dir, name)
			require.NoError(t, os.Symlink(target, link))
			ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
			defer cancel()

			store, err := state.Open(ctx, dir)
			if store != nil {
				_ = store.Close()
			}

			require.Error(t, err, "a symlinked state file must be refused")
			assert.Contains(t, err.Error(), link)
			data, readErr := os.ReadFile(target)
			require.NoError(t, readErr)
			assert.Equal(t, "keep\n", string(data), "nothing may be written through the link")
		})
	}
}
