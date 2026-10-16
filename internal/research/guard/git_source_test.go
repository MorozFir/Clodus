package guard_test

import (
	"os"
	"os/exec"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
)

// EN: git runs git in dir with a hermetic configuration: no global or system files, a fixed identity, no network.
// RU: git запускает git в каталоге dir с герметичной конфигурацией: без глобальных и системных файлов, с фиксированной личностью, без сети.
func git(t *testing.T, dir string, args ...string) {
	t.Helper()
	full := append([]string{"-c", "user.name=Test", "-c", "user.email=test@example.test", "-c", "init.defaultBranch=main"}, args...)
	cmd := exec.CommandContext(t.Context(), "git", full...)
	cmd.Dir = dir
	cmd.Env = append(os.Environ(), "GIT_CONFIG_GLOBAL=/dev/null", "GIT_CONFIG_NOSYSTEM=1", "GIT_TERMINAL_PROMPT=0")
	out, err := cmd.CombinedOutput()
	require.NoError(t, err, "git %v: %s", args, out)
}

func writeFile(t *testing.T, dir, rel, content string) {
	t.Helper()
	path := filepath.Join(dir, rel)
	require.NoError(t, os.MkdirAll(filepath.Dir(path), 0o750))
	require.NoError(t, os.WriteFile(path, []byte(content), 0o600))
}

// EN: initRepo creates a repository in a temporary directory with the tracked files; untracked is written but not added.
// RU: initRepo создает репозиторий во временном каталоге с отслеживаемыми файлами; untracked записывается, но не добавляется.
func initRepo(t *testing.T, tracked map[string]string, untracked string) string {
	t.Helper()
	dir := t.TempDir()
	git(t, dir, "init", "--quiet")
	for rel, content := range tracked {
		writeFile(t, dir, rel, content)
		git(t, dir, "add", "--", rel)
	}
	if untracked != "" {
		writeFile(t, dir, untracked, "package untracked\n")
	}
	return dir
}

func TestGitSource_ListsTrackedFilesOnly(t *testing.T) {
	dir := initRepo(t, map[string]string{
		"main.go":              "package main\n",
		"internal/x/y.go":      "package x\n",
		"docs/with space.md":   "# doc\n",
		"тест/файл.go":         "package t\n",
		"dir with space/a.txt": "a\n",
	}, "scratch.go")
	src := guard.GitSource{Dir: dir}

	files, err := src.List(t.Context())

	require.NoError(t, err)
	assert.ElementsMatch(t, []string{"main.go", "internal/x/y.go", "docs/with space.md", "тест/файл.go", "dir with space/a.txt"}, files,
		"repository-relative paths of tracked files, names with spaces and non-ASCII letters unquoted, untracked files absent")
}

func TestGitSource_ReadReturnsContentUpToLimit(t *testing.T) {
	dir := initRepo(t, map[string]string{"a/b.go": "0123456789abcdef"}, "")
	src := guard.GitSource{Dir: dir}

	whole, err := src.Read("a/b.go", 1024)
	require.NoError(t, err)
	part, err := src.Read("a/b.go", 5)
	require.NoError(t, err)

	assert.Equal(t, "0123456789abcdef", string(whole))
	assert.LessOrEqual(t, len(part), 5, "no more than the limit is returned")
	assert.Equal(t, "01234"[:len(part)], string(part))
	assert.NotEmpty(t, part)
}

func TestGitSource_ReadMissingFileFails(t *testing.T) {
	src := guard.GitSource{Dir: initRepo(t, map[string]string{"a.go": "package a\n"}, "")}

	existing, existingErr := src.Read("a.go", 100)
	_, err := src.Read("missing.go", 100)

	require.NoError(t, existingErr)
	assert.Equal(t, "package a\n", string(existing))
	assert.Error(t, err)
}

func TestGitSource_StatReportsSizeAndTime(t *testing.T) {
	src := guard.GitSource{Dir: initRepo(t, map[string]string{"a.go": "package a\n"}, "")}

	size, modTime, err := src.Stat("a.go")

	require.NoError(t, err)
	assert.Equal(t, int64(len("package a\n")), size)
	assert.False(t, modTime.IsZero())
	_, _, missing := src.Stat("missing.go")
	assert.Error(t, missing)
}

// EN: A working directory that is not a repository has no tracked files; research commands keep working there.
// RU: Рабочий каталог, не являющийся репозиторием, не имеет отслеживаемых файлов; команды исследований там продолжают работать.
func TestGitSource_ListOutsideRepositoryIsEmpty(t *testing.T) {
	repo := guard.GitSource{Dir: initRepo(t, map[string]string{"a.go": "package a\n"}, "")}
	t.Setenv("GIT_CEILING_DIRECTORIES", filepath.Dir(t.TempDir()))
	outside := guard.GitSource{Dir: t.TempDir()}

	inside, insideErr := repo.List(t.Context())
	files, err := outside.List(t.Context())

	require.NoError(t, insideErr)
	assert.Equal(t, []string{"a.go"}, inside)
	require.NoError(t, err, "not being a repository is not an error")
	assert.Empty(t, files)
	idx := guard.NewIndex(outside, minFragment)
	_, found := findIn(t, idx, frag(ledgerSource, 0, 90))
	assert.False(t, found)
}

func TestGitSource_IndexSeesTrackedContentOnly(t *testing.T) {
	dir := initRepo(t, map[string]string{"store.go": ledgerSource}, "scratch.go")
	writeFile(t, dir, "scratch.go", ledgerSource+"// untracked copy\n")
	idx := guard.NewIndex(guard.GitSource{Dir: dir}, minFragment)

	path, found := findIn(t, idx, frag(ledgerSource, 10, 100))

	assert.True(t, found)
	assert.Equal(t, "store.go", path, "the untracked file is not indexed")
	writeFile(t, dir, "store.go", "package ledger\n")
	_, afterEdit := findIn(t, idx, frag(ledgerSource, 10, 100))
	assert.False(t, afterEdit, "the edited tracked file is re-read from disk")
}
