package setup_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// EN: xRelBinDirName is the relative bin directory used by the relative-path scenarios.
// RU: xRelBinDirName - относительный каталог bin, используемый в сценариях с относительным путем.
const xRelBinDirName = "rel-bin-repro"

// EN: xGuardRepoRelDir removes the relative directory that a faulty script run may leave in the repository root, and
// EN: removes it again after the test; the directory must not exist before the run.
// RU: xGuardRepoRelDir удаляет относительный каталог, который ошибочный запуск скрипта мог оставить в корне репозитория,
// RU: и удаляет его после теста; до запуска каталога быть не должно.
func xGuardRepoRelDir(t *testing.T) string {
	t.Helper()
	stray := filepath.Join(bRepoRoot(t), xRelBinDirName)
	require.NoDirExists(t, stray, "a previous run left a stray directory in the repository root")
	t.Cleanup(func() { assert.NoError(t, os.RemoveAll(stray)) })
	return stray
}

// EN: A relative bin directory is relative to the caller's directory: the source build installs there and runs it.
// RU: Относительный каталог bin отсчитывается от каталога вызывающего: сборка из исходников ставит файл туда и запускает его.
func TestInstall_SourceBuildRelativeBinDirResolvesAgainstCallerDir(t *testing.T) {
	cases := []struct {
		name string
		args func() []string
		env  map[string]string
	}{
		{name: "bin-dir flag with separate value", args: func() []string { return []string{"--bin-dir", xRelBinDirName, "--yes"} }},
		{name: "bin-dir flag with equals value", args: func() []string { return []string{"--bin-dir=" + xRelBinDirName, "--yes"} }},
		{name: "CLODUS_BIN_DIR variable", args: func() []string { return []string{"--yes"} }, env: map[string]string{"CLODUS_BIN_DIR": xRelBinDirName}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			stray := xGuardRepoRelDir(t)
			s := bNewSandbox(t)
			for k, v := range tc.env {
				s.env[k] = v
			}

			res := s.run(tc.args()...)

			require.Equal(t, 0, res.code, "the installed binary must be found and run; stderr: %s", res.stderr)
			bRequireExecutable(t, filepath.Join(s.dir, xRelBinDirName, "clodus"))
			assert.NoDirExists(t, stray, "nothing is installed relative to the repository root")
			calls := s.calls("clodus.log")
			require.Len(t, calls, 1, "the installed clodus runs once")
			require.NotEmpty(t, calls[0])
			assert.Equal(t, "setup", calls[0][0])
		})
	}
}
