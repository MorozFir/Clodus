package audit_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/config"
)

func TestModule_ProvidesLoggerInStateDirAndClosesOnStop(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "state")
	var logger *audit.Logger
	app := fx.New(fx.NopLogger, fx.Supply(config.Dir(dir)), audit.Module, fx.Populate(&logger))
	require.NoError(t, app.Err())
	require.NoError(t, app.Start(context.Background()))

	require.NoError(t, logger.Write(context.Background(), audit.Event{Tool: "t", ArgsHash: audit.HashArgs([]byte("a")), Status: "ok"}))
	data, err := os.ReadFile(filepath.Join(dir, "audit.log"))
	require.NoError(t, err)
	assert.Contains(t, string(data), `"tool":"t"`)

	require.NoError(t, app.Stop(context.Background()))
	assert.Error(t, logger.Write(context.Background(), audit.Event{Tool: "t", Status: "ok"}), "the log file is closed on stop")
}

func TestModule_UnusableDirFailsTheGraphNamingPath(t *testing.T) {
	blocker := filepath.Join(t.TempDir(), "blocker")
	require.NoError(t, os.WriteFile(blocker, []byte("x"), 0o600))
	dir := filepath.Join(blocker, "sub")

	app := fx.New(fx.NopLogger, fx.Supply(config.Dir(dir)), audit.Module, fx.Invoke(func(*audit.Logger) {}))

	require.Error(t, app.Err())
	assert.Contains(t, app.Err().Error(), dir)
}

func TestOpen_LogPathIsDirectoryNamesPath(t *testing.T) {
	dir := t.TempDir()
	logPath := filepath.Join(dir, "audit.log")
	require.NoError(t, os.Mkdir(logPath, 0o700))

	_, err := audit.Open(dir)

	require.Error(t, err)
	assert.Contains(t, err.Error(), logPath)
}

func TestWrite_CancelledContextStillWrites(t *testing.T) {
	dir := t.TempDir()
	l, err := audit.Open(dir)
	require.NoError(t, err)
	t.Cleanup(func() { _ = l.Close() })
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	err = l.Write(ctx, audit.Event{Tool: "t", Status: "ok"})

	require.NoError(t, err)
	data, readErr := os.ReadFile(filepath.Join(dir, "audit.log"))
	require.NoError(t, readErr)
	assert.Contains(t, string(data), `"tool":"t"`)
	assert.Equal(t, 1, strings.Count(string(data), "\n"))
}

func TestWrite_AfterCloseFails(t *testing.T) {
	l, err := audit.Open(t.TempDir())
	require.NoError(t, err)
	require.NoError(t, l.Close())

	err = l.Write(context.Background(), audit.Event{Tool: "t", Status: "ok"})

	require.Error(t, err)
}

func TestClose_SecondCloseReportsError(t *testing.T) {
	l, err := audit.Open(t.TempDir())
	require.NoError(t, err)
	require.NoError(t, l.Close())

	assert.Error(t, l.Close())
}
