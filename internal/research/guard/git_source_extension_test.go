package guard_test

import (
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
)

// EN: With Dir inside the repository (not at its root) the source lists the tracked files of the whole repository, with
// EN: repository-relative paths, and reads them from the root.
// RU: Если Dir лежит внутри репозитория (не в его корне), источник перечисляет отслеживаемые файлы всего репозитория с
// RU: путями относительно корня и читает их от корня.
func TestGitSource_SubdirectoryListsWholeRepository(t *testing.T) {
	dir := initRepo(t, map[string]string{
		"cmd/tool/main.go":       "package main\n",
		"internal/ledger/lib.go": ledgerSource,
		"README.md":              "# readme\n",
	}, "")
	src := guard.GitSource{Dir: filepath.Join(dir, "cmd", "tool")}

	files, err := src.List(t.Context())
	require.NoError(t, err)
	content, readErr := src.Read("internal/ledger/lib.go", 1<<20)

	assert.ElementsMatch(t, []string{"cmd/tool/main.go", "internal/ledger/lib.go", "README.md"}, files,
		"all tracked files of the repository, relative to its root")
	require.NoError(t, readErr, "a path of a sibling directory is read from the repository root")
	assert.Equal(t, ledgerSource, string(content))
}

// EN: A fragment of a file in a sibling directory is found when the working directory is a subdirectory of the repository.
// RU: Фрагмент файла из соседнего каталога находится, когда рабочий каталог - подкаталог репозитория.
func TestGitSource_SubdirectoryIndexFindsSiblingFragment(t *testing.T) {
	dir := initRepo(t, map[string]string{
		"cmd/tool/main.go":       "package main\n",
		"internal/ledger/lib.go": ledgerSource,
	}, "")
	idx := guard.NewIndex(guard.GitSource{Dir: filepath.Join(dir, "cmd", "tool")}, minFragment)

	path, found := findIn(t, idx, "explain "+frag(ledgerSource, 10, 100))

	assert.True(t, found, "the fragment from a sibling directory is code of the repository")
	assert.Equal(t, "internal/ledger/lib.go", path)
}
