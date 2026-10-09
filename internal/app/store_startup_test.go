package app_test

import (
	"bytes"
	"context"
	"fmt"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/spf13/cobra"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/app"
	"github.com/MorozFir/clodus/internal/cli"
)

// EN: probeCommand registers a command that needs storage (no storage-free annotation) and prints a fixed line.
// RU: probeCommand регистрирует команду, которой нужно хранилище (без аннотации "без хранилища"), и печатает фиксированную строку.
func probeCommand() fx.Option {
	return cli.AsCommand(func() cli.Command {
		return cli.Command{Cmd: &cobra.Command{
			Use: "probe",
			RunE: func(cmd *cobra.Command, _ []string) error {
				_, err := fmt.Fprintln(cmd.OutOrStdout(), "clodus probe")
				return err
			},
		}}
	})
}

// EN: runIn executes app.Run in the current directory with a bounded context and captures the streams.
// RU: runIn выполняет app.Run в текущем каталоге с ограниченным контекстом и перехватывает потоки.
func runIn(t *testing.T, args ...string) (code int, stdout, stderr string) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	var out, errOut bytes.Buffer
	code = app.Run(ctx, args, app.IO{In: bytes.NewReader(nil), Out: &out, Err: &errOut}, probeCommand())
	return code, out.String(), errOut.String()
}

func TestRun_StartupRecreatesDeletedStateDatabase(t *testing.T) {
	t.Chdir(t.TempDir())
	statePath := filepath.Join(".clodus", "state.db")

	code, _, stderr := runIn(t, "probe")
	require.Equal(t, 0, code, stderr)
	_, err := os.Stat(statePath)
	require.NoError(t, err, "the first run must create the state database")

	for _, name := range []string{"state.db", "state.db-wal", "state.db-shm"} {
		_ = os.Remove(filepath.Join(".clodus", name))
	}
	_, err = os.Stat(statePath)
	require.ErrorIs(t, err, os.ErrNotExist)

	code, stdout, stderr := runIn(t, "probe")

	assert.Equal(t, 0, code, stderr)
	assert.Contains(t, stdout, "clodus")
	_, err = os.Stat(statePath)
	assert.NoError(t, err, "startup must recreate the deleted state database")
}

func TestRun_StartupCreatesAuditLogFile(t *testing.T) {
	t.Chdir(t.TempDir())

	code, _, stderr := runIn(t, "probe")

	require.Equal(t, 0, code, stderr)
	_, err := os.Stat(filepath.Join(".clodus", "audit.log"))
	assert.NoError(t, err, "startup must open the audit log")
}

func TestRun_StartupFailsNamingStatePathWhenDatabaseCannotBeOpened(t *testing.T) {
	t.Chdir(t.TempDir())
	// EN: A directory in place of state.db makes the database unopenable without relying on permissions.
	// RU: Каталог на месте state.db делает базу неоткрываемой без опоры на права доступа.
	require.NoError(t, os.MkdirAll(filepath.Join(".clodus", "state.db"), 0o700))

	code, stdout, stderr := runIn(t, "probe")

	assert.Equal(t, 1, code)
	assert.Empty(t, stdout)
	assert.Contains(t, stderr, "state.db")
}

func TestRun_StartupFailsNamingAuditPathWhenLogCannotBeOpened(t *testing.T) {
	t.Chdir(t.TempDir())
	require.NoError(t, os.MkdirAll(filepath.Join(".clodus", "audit.log"), 0o700))

	code, stdout, stderr := runIn(t, "probe")

	assert.Equal(t, 1, code)
	assert.Empty(t, stdout)
	assert.Contains(t, stderr, "audit.log")
}

func TestRun_StartupFailsWhenStateDirectoryParentIsRegularFile(t *testing.T) {
	t.Chdir(t.TempDir())
	// EN: A regular file named .clodus makes the state directory impossible to create.
	// RU: Обычный файл с именем .clodus делает создание каталога состояния невозможным.
	require.NoError(t, os.WriteFile(".clodus", []byte("x"), 0o600))

	code, stdout, stderr := runIn(t, "probe")

	assert.Equal(t, 1, code)
	assert.Empty(t, stdout)
	assert.Contains(t, stderr, ".clodus")
}
