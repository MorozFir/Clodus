package report_test

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/report"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

func logEntry(session, url, finalURL, text string, offset time.Duration) fetch.Entry {
	return fetch.Entry{
		SessionID:   session,
		URL:         url,
		FinalURL:    finalURL,
		ContentHash: "hash-of-" + url,
		Status:      fetch.StatusOK,
		FetchedAt:   testutil.FixedNow.Add(offset),
		Text:        text,
	}
}

func recordAll(t *testing.T, log *fetch.Log, entries ...fetch.Entry) {
	t.Helper()
	for _, e := range entries {
		require.NoError(t, log.Record(context.Background(), e))
	}
}

func TestFetchLogSource_FindsPageOfTheSession(t *testing.T) {
	log := fetch.NewLog(testutil.OpenStore(t).DB())
	recordAll(t, log, logEntry("s1", urlGoBlog, urlGoBlog, pageGoBlog, 0))
	source := report.NewFetchLogSource(log, "s1")

	page, found, err := source.Lookup(context.Background(), urlGoBlog)

	require.NoError(t, err)
	require.True(t, found)
	assert.Equal(t, pageGoBlog, page.Text)
	assert.False(t, page.Truncated, "the fetch log does not record truncation yet")
}

func TestFetchLogSource_MatchesFinalURL(t *testing.T) {
	log := fetch.NewLog(testutil.OpenStore(t).DB())
	recordAll(t, log, logEntry("s1", "https://short.example.test/x", "https://long.example.test/final", "redirected text", 0))
	source := report.NewFetchLogSource(log, "s1")

	byFinal, foundFinal, err := source.Lookup(context.Background(), "https://long.example.test/final")
	require.NoError(t, err)
	byOriginal, foundOriginal, err := source.Lookup(context.Background(), "https://short.example.test/x")
	require.NoError(t, err)

	require.True(t, foundFinal)
	require.True(t, foundOriginal)
	assert.Equal(t, "redirected text", byFinal.Text)
	assert.Equal(t, "redirected text", byOriginal.Text)
}

func TestFetchLogSource_IgnoresOtherSessionsAndUnknownURLs(t *testing.T) {
	log := fetch.NewLog(testutil.OpenStore(t).DB())
	recordAll(t, log,
		logEntry("other", urlGoBlog, urlGoBlog, pageGoBlog, 0),
		logEntry("s1", urlSpec, urlSpec, "spec text", time.Second),
	)
	source := report.NewFetchLogSource(log, "s1")

	_, foundOther, err := source.Lookup(context.Background(), urlGoBlog)
	require.NoError(t, err)
	_, foundUnknown, err := source.Lookup(context.Background(), "https://never.example.test/")
	require.NoError(t, err)

	assert.False(t, foundOther, "a page fetched in another session does not count")
	assert.False(t, foundUnknown)
}

func TestFetchLogSource_UnsupportedContentEntryHasNoText(t *testing.T) {
	log := fetch.NewLog(testutil.OpenStore(t).DB())
	binary := logEntry("s1", "https://files.example.test/a.zip", "https://files.example.test/a.zip", "", 0)
	binary.Status = fetch.StatusUnsupportedContent
	recordAll(t, log, binary)
	source := report.NewFetchLogSource(log, "s1")

	page, found, err := source.Lookup(context.Background(), "https://files.example.test/a.zip")

	require.NoError(t, err)
	assert.True(t, found, "the URL was fetched")
	assert.Empty(t, page.Text)
}

func TestFetchLogSource_PrefersTheLatestPageWithText(t *testing.T) {
	log := fetch.NewLog(testutil.OpenStore(t).DB())
	unsupported := logEntry("s1", urlGoBlog, urlGoBlog, "", 2*time.Minute)
	unsupported.Status = fetch.StatusUnsupportedContent
	recordAll(t, log,
		logEntry("s1", urlGoBlog, urlGoBlog, "old text", 0),
		logEntry("s1", urlGoBlog, urlGoBlog, "new text", time.Minute),
		unsupported,
	)
	source := report.NewFetchLogSource(log, "s1")

	page, found, err := source.Lookup(context.Background(), urlGoBlog)

	require.NoError(t, err)
	require.True(t, found)
	assert.Equal(t, "new text", page.Text, "a later entry without text does not hide the text of an earlier fetch")
}

func TestFetchLogSource_ReportsStorageFailure(t *testing.T) {
	store := testutil.OpenStore(t)
	log := fetch.NewLog(store.DB())
	require.NoError(t, store.Close())
	source := report.NewFetchLogSource(log, "s1")

	_, _, err := source.Lookup(context.Background(), urlGoBlog)

	requireFailure(t, err)
}

func TestFetchLogSource_FeedsVerification(t *testing.T) {
	log := fetch.NewLog(testutil.OpenStore(t).DB())
	recordAll(t, log, logEntry("s1", urlGoBlog, urlGoBlog, pageGoBlog, 0))
	r := sampleReport()
	r.Findings[0].Citations = r.Findings[0].Citations[:1]
	r.Findings[0].Citations[0].Quote = "CANCELING   a context\ncancels ALL contexts derived from it"

	res, err := report.Verify(context.Background(), r, report.VerifyOptions{
		Source: report.NewFetchLogSource(log, "s1"),
	})

	require.NoError(t, err)
	assert.Equal(t, []report.CitationFailure{{Finding: 1, Citation: 0, Reason: report.ReasonNotFetched}}, res.Failures,
		"only the page that was never fetched fails")
}
