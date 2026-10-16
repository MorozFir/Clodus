package fetch_test

import (
	"fmt"
	"io/fs"
	"math/rand"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/state"
)

// EN: firstMigrationOnly returns the migration set of the fetch log reduced to its first file: the schema as it was
// EN: before the column of the truncation flag was added.
// RU: firstMigrationOnly возвращает набор миграций журнала загрузок, урезанный до первого файла: схему такой, какой она
// RU: была до добавления столбца флага усечения.
func firstMigrationOnly(t *testing.T) state.Migration {
	t.Helper()
	migration := fetch.Migration()
	files, err := fs.ReadDir(migration.FS, ".")
	require.NoError(t, err)
	require.NotEmpty(t, files)
	first := files[0]
	require.True(t, strings.HasPrefix(first.Name(), "00001_"), "the first migration is 00001: %s", first.Name())
	data, err := fs.ReadFile(migration.FS, first.Name())
	require.NoError(t, err)
	return state.Migration{Module: migration.Module, FS: fstest.MapFS{first.Name(): {Data: data}}}
}

// EN: An entry recorded with Truncated true is returned with Truncated true, next to all other fields.
// RU: Запись, добавленная с Truncated равным true, возвращается с Truncated равным true вместе со всеми остальными полями.
func TestLog_RecordsAndReturnsTruncatedTrue(t *testing.T) {
	log := fetch.NewLog(testutil.OpenStore(t).DB())
	ctx := fetchCtx(t)
	want := entry("s", "https://a.example.test/cut", 0)
	want.Truncated = true

	require.NoError(t, log.Record(ctx, want))
	got, err := log.Entries(ctx, "s")

	require.NoError(t, err)
	require.Len(t, got, 1)
	assertSameEntry(t, want, got[0])
	assert.True(t, got[0].Truncated)
}

// EN: An entry recorded with Truncated false (and one recorded without setting it) is returned with Truncated false.
// RU: Запись с Truncated равным false (и запись без установки поля) возвращается с Truncated равным false.
func TestLog_RecordsAndReturnsTruncatedFalse(t *testing.T) {
	log := fetch.NewLog(testutil.OpenStore(t).DB())
	ctx := fetchCtx(t)
	explicit := entry("s", "https://a.example.test/whole", 0)
	explicit.Truncated = false
	implicit := entry("s", "https://a.example.test/default", time.Second)
	cut := entry("s", "https://a.example.test/cut", 2*time.Second)
	cut.Truncated = true
	for _, e := range []fetch.Entry{explicit, implicit, cut} {
		require.NoError(t, log.Record(ctx, e))
	}

	got, err := log.Entries(ctx, "s")

	require.NoError(t, err)
	require.Len(t, got, 3)
	assert.False(t, got[0].Truncated)
	assert.False(t, got[1].Truncated)
	assert.True(t, got[2].Truncated, "the flag is stored per row")
}

// EN: For any entry, Entries returns the Truncated value that was passed to Record (generator: 60 entries over three
// EN: sessions with random flags, texts and times).
// RU: Для любой записи Entries возвращает значение Truncated, переданное в Record (генератор: 60 записей в трех
// RU: сессиях со случайными флагами, текстами и временем).
func TestLog_PropertyEntriesReturnRecordedTruncated(t *testing.T) {
	log := fetch.NewLog(testutil.OpenStore(t).DB())
	ctx := fetchCtx(t)
	rng := rand.New(rand.NewSource(20261033))
	want := map[string][]bool{}
	for i := range 60 {
		session := fmt.Sprintf("session-%d", rng.Intn(3))
		e := entry(session, fmt.Sprintf("https://a.example.test/%d", i), time.Duration(i)*time.Second)
		e.Truncated = rng.Intn(2) == 0
		e.Text = strings.Repeat("текст ", rng.Intn(40))
		require.NoError(t, log.Record(ctx, e))
		want[session] = append(want[session], e.Truncated)
	}
	for session, flags := range want {
		got, err := log.Entries(ctx, session)

		require.NoError(t, err)
		require.Len(t, got, len(flags), session)
		for i, e := range got {
			assert.Equal(t, flags[i], e.Truncated, "%s entry %d", session, i)
		}
	}
}

// EN: The migrations add the column truncated to fetch_log with the default false: a row inserted without naming the
// EN: column reads as not truncated, and the column accepts the flag.
// RU: Миграции добавляют в fetch_log столбец truncated со значением по умолчанию false: строка, вставленная без указания
// RU: столбца, читается как не усеченная, а столбец принимает флаг.
func TestLog_MigrationAddsTruncatedColumnDefaultFalse(t *testing.T) {
	store := testutil.OpenStore(t)
	ctx := fetchCtx(t)
	var column string
	err := store.DB().QueryRowContext(ctx,
		"SELECT name FROM pragma_table_info('fetch_log') WHERE name = 'truncated'").Scan(&column)
	require.NoError(t, err, "fetch_log has a column truncated")
	assert.Equal(t, "truncated", column)

	_, err = store.DB().ExecContext(ctx,
		"INSERT INTO fetch_log (session_id, url, final_url, content_hash, status, fetched_at, text) VALUES ('s', 'u', 'f', 'h', 'ok', '2026-10-10T00:00:00Z', 't')")
	require.NoError(t, err)

	var truncated int
	require.NoError(t, store.DB().QueryRowContext(ctx, "SELECT truncated FROM fetch_log WHERE session_id = 's'").Scan(&truncated))
	assert.Equal(t, 0, truncated, "the default is false")
}

// EN: A database created before the column existed keeps its rows when the new migration is applied: the old row reads
// EN: as not truncated with all other fields intact, and new rows carry the flag. Applying the migrations again is a no-op.
// RU: База, созданная до появления столбца, сохраняет строки при применении новой миграции: старая строка читается как не
// RU: усеченная с неизменными остальными полями, а новые строки несут флаг. Повторное применение миграций ничего не меняет.
func TestLog_MigrationKeepsExistingRows(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "state")
	ctx := fetchCtx(t)
	old, err := state.Open(ctx, dir, firstMigrationOnly(t))
	require.NoError(t, err)
	oldEntry := entry("s", "https://a.example.test/old", 0)
	_, err = old.DB().ExecContext(ctx,
		"INSERT INTO fetch_log (session_id, url, final_url, content_hash, status, fetched_at, text) VALUES (?, ?, ?, ?, ?, ?, ?)",
		oldEntry.SessionID, oldEntry.URL, oldEntry.FinalURL, oldEntry.ContentHash, oldEntry.Status,
		oldEntry.FetchedAt.UTC().Format(time.RFC3339Nano), oldEntry.Text)
	require.NoError(t, err)
	require.NoError(t, old.Close())

	upgraded, err := state.Open(ctx, dir, fetch.Migration())
	require.NoError(t, err, "the new migration applies over an existing database")
	log := fetch.NewLog(upgraded.DB())
	fresh := entry("s", "https://a.example.test/new", time.Minute)
	fresh.Truncated = true
	require.NoError(t, log.Record(ctx, fresh))
	require.NoError(t, upgraded.Close())

	again, err := state.Open(ctx, dir, fetch.Migration())
	require.NoError(t, err, "opening again applies nothing new")
	t.Cleanup(func() { _ = again.Close() })
	got, err := fetch.NewLog(again.DB()).Entries(ctx, "s")
	require.NoError(t, err)
	require.Len(t, got, 2)
	assertSameEntry(t, oldEntry, got[0])
	assert.False(t, got[0].Truncated, "a row from before the column reads as not truncated")
	assertSameEntry(t, fresh, got[1])
	assert.True(t, got[1].Truncated)
}
