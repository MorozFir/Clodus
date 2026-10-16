package state_test

import (
	"context"
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"testing"
	"testing/fstest"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/state"
)

// EN: sqlFile builds a goose migration file body from Up and Down statements.
// RU: sqlFile строит тело файла миграции goose из операторов Up и Down.
func sqlFile(up, down string) *fstest.MapFile {
	return &fstest.MapFile{Data: []byte("-- +goose Up\n" + up + "\n-- +goose Down\n" + down + "\n")}
}

// EN: alphaMigrations is a three-step migration set where each step depends on the previous one.
// RU: alphaMigrations - набор из трех миграций, где каждый шаг зависит от предыдущего.
func alphaMigrations() fstest.MapFS {
	return fstest.MapFS{
		"00001_create_items.sql": sqlFile(
			"CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT NOT NULL);\n"+
				"INSERT INTO items (id, name) VALUES (1, 'seed');",
			"DROP TABLE items;"),
		"00002_add_note.sql": sqlFile(
			"ALTER TABLE items ADD COLUMN note TEXT NOT NULL DEFAULT 'n/a';",
			"SELECT 1;"),
		"00003_index_name.sql": sqlFile(
			"CREATE INDEX items_name_idx ON items (name);",
			"DROP INDEX items_name_idx;"),
	}
}

func countRows(t *testing.T, s *state.Store, table string) int {
	t.Helper()
	var n int
	require.NoError(t, s.DB().QueryRowContext(context.Background(), "SELECT COUNT(*) FROM "+table).Scan(&n))
	return n
}

func TestOpen_AppliesMigrationsOnceInOrder(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	migrations := state.Migration{Module: "alpha", FS: alphaMigrations()}

	s, err := state.Open(ctx, dir, migrations)
	require.NoError(t, err)

	applied, err := s.Applied(ctx, "alpha")
	require.NoError(t, err)
	assert.Equal(t, []int64{1, 2, 3}, applied)

	// EN: Step 2 alters the table created by step 1, so a wrong order would have failed Open.
	// RU: Шаг 2 изменяет таблицу, созданную шагом 1, поэтому неверный порядок провалил бы Open.
	var note string
	require.NoError(t, s.DB().QueryRowContext(ctx, "SELECT note FROM items WHERE id = 1").Scan(&note))
	assert.Equal(t, "n/a", note)
	require.NoError(t, s.Close())

	// EN: A second open must not apply anything again: the seed row stays single.
	// RU: Повторное открытие ничего не применяет заново: строка seed остается одна.
	s2, err := state.Open(ctx, dir, migrations)
	require.NoError(t, err)
	t.Cleanup(func() { _ = s2.Close() })

	applied, err = s2.Applied(ctx, "alpha")
	require.NoError(t, err)
	assert.Equal(t, []int64{1, 2, 3}, applied)
	assert.Equal(t, 1, countRows(t, s2, "items"))
}

func TestOpen_AppliesOnlyNewMigrationsOnReopen(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()

	first := alphaMigrations()
	s, err := state.Open(ctx, dir, state.Migration{Module: "alpha", FS: first})
	require.NoError(t, err)
	require.NoError(t, s.Close())

	second := alphaMigrations()
	second["00004_add_flag.sql"] = sqlFile(
		"ALTER TABLE items ADD COLUMN flag INTEGER NOT NULL DEFAULT 0;",
		"SELECT 1;")
	s2, err := state.Open(ctx, dir, state.Migration{Module: "alpha", FS: second})
	require.NoError(t, err)
	t.Cleanup(func() { _ = s2.Close() })

	applied, err := s2.Applied(ctx, "alpha")
	require.NoError(t, err)
	assert.Equal(t, []int64{1, 2, 3, 4}, applied)
}

func TestOpen_KeepsVersionsPerModule(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	alpha := state.Migration{Module: "alpha", FS: alphaMigrations()}
	beta := state.Migration{Module: "beta", FS: fstest.MapFS{
		"00001_create_events.sql": sqlFile("CREATE TABLE events (id INTEGER PRIMARY KEY);", "DROP TABLE events;"),
	}}

	s, err := state.Open(ctx, dir, alpha, beta)
	require.NoError(t, err)
	t.Cleanup(func() { _ = s.Close() })

	gotAlpha, err := s.Applied(ctx, "alpha")
	require.NoError(t, err)
	gotBeta, err := s.Applied(ctx, "beta")
	require.NoError(t, err)
	assert.Equal(t, []int64{1, 2, 3}, gotAlpha)
	assert.Equal(t, []int64{1}, gotBeta)
}

func TestOpen_BrokenMigrationFailsNamingModule(t *testing.T) {
	ctx := context.Background()
	broken := state.Migration{Module: "gamma", FS: fstest.MapFS{
		"00001_bad.sql": sqlFile("CREATE TABEL nope (id INTEGER);", "SELECT 1;"),
	}}

	s, err := state.Open(ctx, t.TempDir(), broken)

	require.Error(t, err)
	assert.Nil(t, s)
	assert.Contains(t, err.Error(), "gamma")
}

func TestOpen_CreatesMissingDirectory(t *testing.T) {
	ctx := context.Background()
	dir := filepath.Join(t.TempDir(), "nested", ".clodus")

	s, err := state.Open(ctx, dir)
	require.NoError(t, err)
	t.Cleanup(func() { _ = s.Close() })

	info, statErr := os.Stat(filepath.Join(dir, "state.db"))
	require.NoError(t, statErr)
	assert.False(t, info.IsDir())
}

func TestOpen_RecreatesDeletedDatabase(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	migrations := state.Migration{Module: "alpha", FS: alphaMigrations()}

	s, err := state.Open(ctx, dir, migrations)
	require.NoError(t, err)
	_, err = s.DB().ExecContext(ctx, "INSERT INTO items (id, name) VALUES (2, 'extra')")
	require.NoError(t, err)
	require.NoError(t, s.Close())

	leftovers, err := filepath.Glob(filepath.Join(dir, "state.db*"))
	require.NoError(t, err)
	require.NotEmpty(t, leftovers)
	for _, f := range leftovers {
		require.NoError(t, os.Remove(f))
	}

	s2, err := state.Open(ctx, dir, migrations)
	require.NoError(t, err)
	t.Cleanup(func() { _ = s2.Close() })

	// EN: The database is new: only the seed row of migration 1 exists and all versions are applied again.
	// RU: База новая: существует только строка seed из миграции 1, а все версии применены заново.
	assert.Equal(t, 1, countRows(t, s2, "items"))
	applied, err := s2.Applied(ctx, "alpha")
	require.NoError(t, err)
	assert.Equal(t, []int64{1, 2, 3}, applied)
}

func TestOpen_ConcurrentWritersBothSucceed(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	migrations := state.Migration{Module: "writes", FS: fstest.MapFS{
		"00001_create_writes.sql": sqlFile(
			"CREATE TABLE writes (id INTEGER PRIMARY KEY AUTOINCREMENT, src TEXT NOT NULL);",
			"DROP TABLE writes;"),
	}}

	first, err := state.Open(ctx, dir, migrations)
	require.NoError(t, err)
	t.Cleanup(func() { _ = first.Close() })
	second, err := state.Open(ctx, dir, migrations)
	require.NoError(t, err)
	t.Cleanup(func() { _ = second.Close() })

	var mode string
	require.NoError(t, first.DB().QueryRowContext(ctx, "PRAGMA journal_mode").Scan(&mode))
	assert.Equal(t, "wal", mode)
	var busy int
	require.NoError(t, first.DB().QueryRowContext(ctx, "PRAGMA busy_timeout").Scan(&busy))
	assert.Positive(t, busy)

	const perWriter = 100
	stores := map[string]*state.Store{"first": first, "second": second}
	errs := make(chan error, 2*perWriter)
	var wg sync.WaitGroup
	for src, store := range stores {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for range perWriter {
				if _, execErr := store.DB().ExecContext(ctx, "INSERT INTO writes (src) VALUES (?)", src); execErr != nil {
					errs <- execErr
				}
			}
		}()
	}
	done := make(chan struct{})
	go func() { wg.Wait(); close(done) }()
	select {
	case <-done:
	case <-time.After(60 * time.Second):
		t.Fatal("concurrent writers did not finish in time")
	}
	close(errs)

	for e := range errs {
		assert.NoError(t, e)
	}
	assert.Equal(t, 2*perWriter, countRows(t, first, "writes"))
}

func TestOpen_UnwritableDirNamesPath(t *testing.T) {
	// EN: The parent of the target directory is a regular file, so the directory cannot exist.
	// RU: Родитель целевого каталога - обычный файл, поэтому каталог не может существовать.
	blocker := filepath.Join(t.TempDir(), "blocker")
	require.NoError(t, os.WriteFile(blocker, []byte("x"), 0o600))
	dir := filepath.Join(blocker, ".clodus")

	s, err := state.Open(context.Background(), dir)

	require.Error(t, err)
	assert.Nil(t, s)
	assert.Contains(t, err.Error(), dir)
}

// EN: Property: opening a store twice with the same migrations records the same versions both times.
// RU: Свойство: двойное открытие хранилища с теми же миграциями записывает одни и те же версии.
func TestOpen_PropertyVersionsStableAcrossReopen(t *testing.T) {
	ctx := context.Background()
	rng := rand.New(rand.NewSource(20261009))

	for i := range 20 {
		count := 1 + rng.Intn(6)
		seen := map[int64]bool{}
		files := fstest.MapFS{}
		var want []int64
		for len(want) < count {
			v := int64(1 + rng.Intn(60))
			if seen[v] {
				continue
			}
			seen[v] = true
			want = append(want, v)
			files[fmt.Sprintf("%05d_create_t%d.sql", v, v)] = sqlFile(
				fmt.Sprintf("CREATE TABLE t%d (id INTEGER PRIMARY KEY);", v),
				fmt.Sprintf("DROP TABLE t%d;", v))
		}
		sort.Slice(want, func(a, b int) bool { return want[a] < want[b] })
		migrations := state.Migration{Module: "prop", FS: files}
		dir := t.TempDir()

		s, err := state.Open(ctx, dir, migrations)
		require.NoError(t, err, "iteration %d", i)
		firstVersions, err := s.Applied(ctx, "prop")
		require.NoError(t, err)
		require.NoError(t, s.Close())

		s2, err := state.Open(ctx, dir, migrations)
		require.NoError(t, err, "iteration %d", i)
		secondVersions, err := s2.Applied(ctx, "prop")
		require.NoError(t, err)
		require.NoError(t, s2.Close())

		assert.Equal(t, want, firstVersions, "iteration %d", i)
		assert.Equal(t, firstVersions, secondVersions, "iteration %d", i)
	}
}
