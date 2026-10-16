package state_test

import (
	"context"
	"os"
	"testing"
	"testing/fstest"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/config"
	"github.com/MorozFir/clodus/internal/state"
)

func lifecycleMigration(module string, version string) state.Migration {
	return state.Migration{
		Module: module,
		FS: fstest.MapFS{
			version + "_init.sql": {Data: []byte("-- +goose Up\nCREATE TABLE " + module + "_items (id INTEGER PRIMARY KEY);\n-- +goose Down\nDROP TABLE " + module + "_items;\n")},
		},
	}
}

func TestAsMigration_CollectsMigrationsAndStoreAppliesThem(t *testing.T) {
	dir := t.TempDir() + "/state"
	var store *state.Store
	app := fx.New(
		fx.NopLogger,
		fx.Supply(config.Dir(dir)),
		state.Module,
		state.AsMigration(func() state.Migration { return lifecycleMigration("alpha", "00001") }),
		state.AsMigration(func() state.Migration { return lifecycleMigration("beta", "00002") }),
		fx.Populate(&store),
	)
	require.NoError(t, app.Err())
	require.NoError(t, app.Start(context.Background()))

	alpha, err := store.Applied(context.Background(), "alpha")
	require.NoError(t, err)
	beta, err := store.Applied(context.Background(), "beta")
	require.NoError(t, err)

	assert.Equal(t, []int64{1}, alpha)
	assert.Equal(t, []int64{2}, beta)

	require.NoError(t, app.Stop(context.Background()))
	assert.Error(t, store.DB().PingContext(context.Background()), "the store is closed when the application stops")
}

func TestStore_NewWithoutMigrationsStillOpens(t *testing.T) {
	var store *state.Store
	app := fx.New(fx.NopLogger, fx.Supply(config.Dir(t.TempDir())), state.Module, fx.Populate(&store))
	require.NoError(t, app.Err())

	require.NoError(t, store.DB().PingContext(context.Background()))
	require.NoError(t, app.Stop(context.Background()))
}

func TestStore_NewFailureIsReportedByTheGraph(t *testing.T) {
	app := fx.New(
		fx.NopLogger,
		fx.Supply(config.Dir(t.TempDir())),
		state.Module,
		state.AsMigration(func() state.Migration { return lifecycleMigration("Bad-Name", "00001") }),
		fx.Invoke(func(*state.Store) {}),
	)

	err := app.Err()

	require.Error(t, err)
	assert.Contains(t, err.Error(), "invalid migration module name")
}

func TestOpen_InvalidModuleNameIsRejected(t *testing.T) {
	for _, name := range []string{"", "Upper", "1abc", "with-dash", "a;drop", "a b"} {
		t.Run(name, func(t *testing.T) {
			_, err := state.Open(context.Background(), t.TempDir(), state.Migration{Module: name, FS: fstest.MapFS{}})

			require.ErrorIs(t, err, state.ErrInvalidModule)
		})
	}
}

func TestApplied_ModuleWithoutMigrationFilesIsEmpty(t *testing.T) {
	s, err := state.Open(context.Background(), t.TempDir(), state.Migration{Module: "empty", FS: fstest.MapFS{}})
	require.NoError(t, err)
	t.Cleanup(func() { _ = s.Close() })

	versions, err := s.Applied(context.Background(), "empty")

	require.NoError(t, err)
	assert.Empty(t, versions)
}

func TestApplied_UnknownModuleFails(t *testing.T) {
	s, err := state.Open(context.Background(), t.TempDir(), lifecycleMigration("known", "00001"))
	require.NoError(t, err)
	t.Cleanup(func() { _ = s.Close() })

	_, err = s.Applied(context.Background(), "other")

	require.ErrorIs(t, err, state.ErrUnknownModule)
	assert.Contains(t, err.Error(), "other")
}

func TestApplied_FailsAfterCloseNamingModule(t *testing.T) {
	s, err := state.Open(context.Background(), t.TempDir(), lifecycleMigration("known", "00001"))
	require.NoError(t, err)
	require.NoError(t, s.Close())

	_, err = s.Applied(context.Background(), "known")

	require.Error(t, err)
	assert.Contains(t, err.Error(), "known")
}

func TestOpen_CancelledContextFails(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	_, err := state.Open(ctx, t.TempDir(), lifecycleMigration("known", "00001"))

	require.Error(t, err)
}

func TestOpen_DirectoryPathBlockedByFileNamesPath(t *testing.T) {
	file := t.TempDir() + "/blocker"
	require.NoError(t, writeFile(file))

	_, err := state.Open(context.Background(), file+"/sub")

	require.Error(t, err)
	assert.Contains(t, err.Error(), file)
}

func writeFile(path string) error {
	return os.WriteFile(path, []byte("x"), 0o600)
}
