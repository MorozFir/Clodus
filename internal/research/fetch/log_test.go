package fetch_test

import (
	"context"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/state"
)

func entry(session, url string, offset time.Duration) fetch.Entry {
	return fetch.Entry{
		SessionID:   session,
		URL:         url,
		FinalURL:    url + "/final",
		ContentHash: hashOf("text of " + url),
		Status:      fetch.StatusOK,
		FetchedAt:   testutil.FixedNow.Add(offset),
		Text:        "text of " + url,
	}
}

func assertSameEntry(t *testing.T, want, got fetch.Entry) {
	t.Helper()
	assert.Equal(t, want.SessionID, got.SessionID)
	assert.Equal(t, want.URL, got.URL)
	assert.Equal(t, want.FinalURL, got.FinalURL)
	assert.Equal(t, want.ContentHash, got.ContentHash)
	assert.Equal(t, want.Status, got.Status)
	assert.Equal(t, want.Text, got.Text)
	assert.True(t, want.FetchedAt.Equal(got.FetchedAt), "fetched at %v, want %v", got.FetchedAt, want.FetchedAt)
}

func TestLog_RecordsEntryPerSession(t *testing.T) {
	store := testutil.OpenStore(t)
	log := fetch.NewLog(store.DB())
	ctx := fetchCtx(t)
	first := entry("session-1", "https://a.example.test/one", 0)
	second := entry("session-1", "https://a.example.test/two", time.Minute)
	other := entry("session-2", "https://b.example.test/three", 2*time.Minute)
	second.Text = "многострочный текст\nс юникодом 日本語 🚀\n" + strings.Repeat("long ", 20000)
	for _, e := range []fetch.Entry{first, second, other} {
		require.NoError(t, log.Record(ctx, e))
	}

	got, err := log.Entries(ctx, "session-1")
	require.NoError(t, err)
	require.Len(t, got, 2)
	assertSameEntry(t, first, got[0])
	assertSameEntry(t, second, got[1])

	gotOther, err := log.Entries(ctx, "session-2")
	require.NoError(t, err)
	require.Len(t, gotOther, 1)
	assertSameEntry(t, other, gotOther[0])

	none, err := log.Entries(ctx, "unknown-session")
	require.NoError(t, err)
	assert.Empty(t, none)
}

func TestLog_RecordsEveryFetchOfTheSameURL(t *testing.T) {
	log := fetch.NewLog(testutil.OpenStore(t).DB())
	ctx := fetchCtx(t)
	require.NoError(t, log.Record(ctx, entry("s", "https://a.example.test/page", 0)))
	unsupported := entry("s", "https://a.example.test/page", time.Second)
	unsupported.Status = fetch.StatusUnsupportedContent
	unsupported.Text = ""
	require.NoError(t, log.Record(ctx, unsupported))

	got, err := log.Entries(ctx, "s")

	require.NoError(t, err)
	require.Len(t, got, 2)
	assert.Equal(t, "ok", got[0].Status)
	assert.Equal(t, "unsupported-content", got[1].Status)
}

func TestLog_StoresValuesVerbatimUsingParameters(t *testing.T) {
	store := testutil.OpenStore(t)
	log := fetch.NewLog(store.DB())
	ctx := fetchCtx(t)
	hostile := entry("s'); DROP TABLE fetch_log;--", "https://a.example.test/?q='; DELETE FROM fetch_log;--", 0)
	hostile.Text = "'); DROP TABLE fetch_log;-- \"quoted\" %s \x00 end"
	require.NoError(t, log.Record(ctx, hostile))

	got, err := log.Entries(ctx, hostile.SessionID)

	require.NoError(t, err)
	require.Len(t, got, 1)
	assertSameEntry(t, hostile, got[0])
	var count int
	require.NoError(t, store.DB().QueryRowContext(ctx, "SELECT COUNT(*) FROM fetch_log").Scan(&count))
	assert.Equal(t, 1, count)
}

func TestLog_MigrationAppliedOnOpen(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "state")
	ctx := fetchCtx(t)
	migration := fetch.Migration()
	assert.Equal(t, "research_fetch", migration.Module)

	store, err := state.Open(ctx, dir, migration)
	require.NoError(t, err)
	applied, err := store.Applied(ctx, "research_fetch")
	require.NoError(t, err)
	assert.NotEmpty(t, applied, "the module migrations are applied")
	var name string
	require.NoError(t, store.DB().QueryRowContext(ctx, "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'fetch_log'").Scan(&name))
	assert.Equal(t, "fetch_log", name)
	require.NoError(t, fetch.NewLog(store.DB()).Record(ctx, entry("s", "https://a.example.test/", 0)))
	require.NoError(t, store.Close())

	reopened, err := state.Open(ctx, dir, fetch.Migration())
	require.NoError(t, err, "opening again applies nothing new and keeps the rows")
	t.Cleanup(func() { _ = reopened.Close() })
	again, err := reopened.Applied(ctx, "research_fetch")
	require.NoError(t, err)
	assert.Equal(t, applied, again)
	rows, err := fetch.NewLog(reopened.DB()).Entries(ctx, "s")
	require.NoError(t, err)
	assert.Len(t, rows, 1)
}

func TestLog_NewLogFromStoreUsesTheStoreDatabase(t *testing.T) {
	store := testutil.OpenStore(t)
	ctx := fetchCtx(t)
	require.NoError(t, fetch.NewLogFromStore(store).Record(ctx, entry("s", "https://a.example.test/", 0)))

	got, err := fetch.NewLog(store.DB()).Entries(ctx, "s")

	require.NoError(t, err)
	assert.Len(t, got, 1)
}

func TestLog_FailsWhenDatabaseIsClosed(t *testing.T) {
	store := testutil.OpenStore(t)
	log := fetch.NewLog(store.DB())
	ctx := fetchCtx(t)
	require.NoError(t, log.Record(ctx, entry("s", "https://a.example.test/", 0)))
	require.NoError(t, store.Close())

	recordErr := log.Record(ctx, entry("s", "https://a.example.test/2", 0))
	_, entriesErr := log.Entries(ctx, "s")

	require.Error(t, recordErr)
	require.Error(t, entriesErr)
}

func TestLog_RecordWithCancelledContextFails(t *testing.T) {
	log := fetch.NewLog(testutil.OpenStore(t).DB())
	require.NoError(t, log.Record(fetchCtx(t), entry("s", "https://a.example.test/", 0)))
	cancelled, cancel := context.WithCancel(context.Background())
	cancel()

	err := log.Record(cancelled, entry("s", "https://a.example.test/2", 0))

	require.ErrorIs(t, err, context.Canceled)
	rows, listErr := log.Entries(fetchCtx(t), "s")
	require.NoError(t, listErr)
	assert.Len(t, rows, 1, "the cancelled write stored nothing")
}
