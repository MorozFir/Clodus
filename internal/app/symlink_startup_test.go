package app_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// EN: A storage-using command must fail with exit code 1 naming the path when .clodus is a symlink, and create nothing in the target.
// RU: Команда с хранилищем должна завершиться кодом 1 с именем пути, если .clodus - символическая ссылка, и ничего не создать в цели.
func TestRun_StartupRefusesSymlinkedStateDirectory(t *testing.T) {
	root := t.TempDir()
	target := filepath.Join(root, "victim")
	require.NoError(t, os.MkdirAll(target, 0o700))
	work := filepath.Join(root, "work")
	require.NoError(t, os.MkdirAll(work, 0o700))
	require.NoError(t, os.Symlink(target, filepath.Join(work, ".clodus")))
	t.Chdir(work)

	code, stdout, stderr := runIn(t, "probe")

	assert.Equal(t, 1, code)
	assert.Empty(t, stdout)
	assert.Contains(t, stderr, ".clodus")
	entries, err := os.ReadDir(target)
	require.NoError(t, err)
	assert.Empty(t, entries, "nothing may be created in the link target")
}

// EN: A symlinked state file inside .clodus must fail startup with exit code 1 naming the path and leave the target unchanged.
// RU: Файл состояния-символическая ссылка внутри .clodus должен прерывать запуск кодом 1 с именем пути и не менять цель.
func TestRun_StartupRefusesSymlinkedStateFile(t *testing.T) {
	for _, name := range []string{"state.db", "state.lock"} {
		t.Run(name, func(t *testing.T) {
			root := t.TempDir()
			work := filepath.Join(root, "work")
			require.NoError(t, os.MkdirAll(filepath.Join(work, ".clodus"), 0o700))
			target := filepath.Join(root, "victim.txt")
			require.NoError(t, os.WriteFile(target, []byte("keep\n"), 0o600))
			require.NoError(t, os.Symlink(target, filepath.Join(work, ".clodus", name)))
			t.Chdir(work)

			code, stdout, stderr := runIn(t, "probe")

			assert.Equal(t, 1, code)
			assert.Empty(t, stdout)
			assert.Contains(t, stderr, name)
			data, err := os.ReadFile(target)
			require.NoError(t, err)
			assert.Equal(t, "keep\n", string(data), "nothing may be written through the link")
		})
	}
}

// EN: Storage-free commands must keep succeeding even when .clodus is a symlink.
// RU: Команды без хранилища должны по-прежнему успешно работать, даже если .clodus - символическая ссылка.
func TestRun_StorageFreeVersionSucceedsWithSymlinkedStateDirectory(t *testing.T) {
	root := t.TempDir()
	target := filepath.Join(root, "victim")
	require.NoError(t, os.MkdirAll(target, 0o700))
	work := filepath.Join(root, "work")
	require.NoError(t, os.MkdirAll(work, 0o700))
	require.NoError(t, os.Symlink(target, filepath.Join(work, ".clodus")))
	t.Chdir(work)

	code, stdout, stderr := runIn(t, "version")

	assert.Equal(t, 0, code, stderr)
	assert.Contains(t, stdout, "clodus")
	entries, err := os.ReadDir(target)
	require.NoError(t, err)
	assert.Empty(t, entries)
}
