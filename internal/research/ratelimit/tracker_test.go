package ratelimit_test

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/ratelimit"
)

func TestTracker_AdmitStopsAtQuotaWithReasonQuota(t *testing.T) {
	e := newEnv(t, nil)
	ctx := context.Background()

	admitAll(t, e.tracker, "p", 3, 3)
	err4 := e.tracker.Admit(ctx, "p", 3)
	err5 := e.tracker.Admit(ctx, "p", 3)

	for _, err := range []error{err4, err5} {
		var rej *ratelimit.Rejection
		require.ErrorAs(t, err, &rej)
		assert.Equal(t, ratelimit.ReasonQuota, rej.Reason)
		assert.Equal(t, "quota", rej.FailureReason())
		assert.ErrorIs(t, err, ratelimit.ErrQuota)
		assert.NotErrorIs(t, err, ratelimit.ErrRateLimit)
	}
	row := countsOf(t, e.tracker, "s-main", "p")
	assert.Equal(t, 3, row.RequestsToday, "rejected attempts are not counted")
	assert.Equal(t, 3, row.RequestsSession)
	assert.Equal(t, 3, storedTotal(t, e.store.DB(), "p"))
	require.NoError(t, e.tracker.Admit(ctx, "other", 3), "the quota is kept per provider")
}

func TestTracker_QuotaZeroMeansNoDailyQuota(t *testing.T) {
	e := newEnv(t, nil)

	admitAll(t, e.tracker, "p", 0, 25)

	assert.Equal(t, 25, countsOf(t, e.tracker, "s-main", "p").RequestsToday)
}

func TestTracker_StoredCountAboveQuotaIsRejected(t *testing.T) {
	e := newEnv(t, nil)
	admitAll(t, e.tracker, "p", 0, 5)

	err := e.tracker.Admit(context.Background(), "p", 3)

	require.ErrorIs(t, err, ratelimit.ErrQuota, "a quota lowered below the stored count rejects")
	assert.Equal(t, 5, storedTotal(t, e.store.DB(), "p"), "the rejection stores nothing")
}

func TestTracker_CountsPersistAcrossReopen(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "state")
	clock := newClock(epoch)
	first, err := openStoreAtErr(dir)
	require.NoError(t, err)
	tr := ratelimit.NewTracker(first.DB(), ratelimit.WithTrackerClock(clock.Now), ratelimit.WithSessionID("before"))
	admitAll(t, tr, "p", 2, 2)
	require.NoError(t, first.Close())

	second := openStoreAt(t, dir)
	tr2 := ratelimit.NewTracker(second.DB(), ratelimit.WithTrackerClock(clock.Now), ratelimit.WithSessionID("after"))

	row := countsOf(t, tr2, "after", "p")
	assert.Equal(t, 2, row.RequestsToday, "today's count survives the reopen")
	assert.Equal(t, 0, row.RequestsSession, "the new session starts at zero")
	require.ErrorIs(t, tr2.Admit(context.Background(), "p", 2), ratelimit.ErrQuota, "the exhausted quota survives the reopen")
	assert.Equal(t, 2, countsOf(t, tr2, "before", "p").RequestsSession, "the old session keeps its count")
}

func TestTracker_NewUTCDayRestartsCount(t *testing.T) {
	zone := time.FixedZone("UTC+3", 3*3600)
	// EN: 23:59:59 UTC on 2026-10-16
	// RU: 23:59:59 UTC, 16 октября 2026
	clock := newClock(time.Date(2026, 10, 17, 2, 59, 59, 0, zone))
	store := openStore(t)
	tr := ratelimit.NewTracker(store.DB(), ratelimit.WithTrackerClock(clock.Now), ratelimit.WithSessionID("s"))
	ctx := context.Background()
	admitAll(t, tr, "p", 2, 2)
	require.ErrorIs(t, tr.Admit(ctx, "p", 2), ratelimit.ErrQuota, "the quota of the first day is exhausted")

	// EN: 00:00:00 UTC on 2026-10-17
	// RU: 00:00:00 UTC, 17 октября 2026
	clock.Set(time.Date(2026, 10, 17, 3, 0, 0, 0, zone))
	err := tr.Admit(ctx, "p", 2)

	require.NoError(t, err, "a new UTC day admits again")
	assert.Equal(t, 1, countsOf(t, tr, "s", "p").RequestsToday, "today's count restarts at zero")
	rows, qerr := store.DB().QueryContext(ctx, "SELECT requests FROM usage_daily WHERE provider = ? ORDER BY day", "p")
	require.NoError(t, qerr)
	defer func() { _ = rows.Close() }()
	var stored []int
	for rows.Next() {
		var n int
		require.NoError(t, rows.Scan(&n))
		stored = append(stored, n)
	}
	require.NoError(t, rows.Err())
	assert.Equal(t, []int{2, 1}, stored, "the previous day's count stays stored")
}

func TestTracker_TwoStoresOnOneFileShareCounts(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "state")
	clock := newClock(epoch)
	storeA := openStoreAt(t, dir)
	storeB := openStoreAt(t, dir)
	a := ratelimit.NewTracker(storeA.DB(), ratelimit.WithTrackerClock(clock.Now), ratelimit.WithSessionID("proc-a"))
	b := ratelimit.NewTracker(storeB.DB(), ratelimit.WithTrackerClock(clock.Now), ratelimit.WithSessionID("proc-b"))
	ctx := context.Background()

	admitAll(t, a, "p", 5, 3)
	admitAll(t, b, "p", 5, 2)

	assert.Equal(t, 5, countsOf(t, a, "proc-a", "p").RequestsToday)
	assert.Equal(t, 5, countsOf(t, b, "proc-b", "p").RequestsToday)
	assert.Equal(t, 3, countsOf(t, b, "proc-a", "p").RequestsSession, "sessions are kept apart")
	assert.Equal(t, 2, countsOf(t, a, "proc-b", "p").RequestsSession)
	require.ErrorIs(t, a.Admit(ctx, "p", 5), ratelimit.ErrQuota)
	require.ErrorIs(t, b.Admit(ctx, "p", 5), ratelimit.ErrQuota)

	require.NoError(t, a.RecordFailure(ctx, "p", "timeout"))
	failure := countsOf(t, b, "proc-b", "p").LastFailure
	require.NotNil(t, failure, "a failure recorded by one process is visible to the other")
	assert.Equal(t, "timeout", failure.Reason)
}

func TestTracker_ConcurrentTrackersNeverExceedQuota(t *testing.T) {
	const (
		trackers = 4
		quota    = 10
		attempts = 40
	)
	dir := filepath.Join(t.TempDir(), "state")
	clock := newClock(epoch)
	all := make([]*ratelimit.Tracker, 0, trackers)
	for i := range trackers {
		store := openStoreAt(t, dir)
		all = append(all, ratelimit.NewTracker(store.DB(), ratelimit.WithTrackerClock(clock.Now), ratelimit.WithSessionID(fmt.Sprintf("proc-%d", i))))
	}
	var admitted, rejected, failed atomic.Int64
	var wg sync.WaitGroup

	for i := range attempts {
		wg.Add(1)
		go func() {
			defer wg.Done()
			switch err := all[i%trackers].Admit(context.Background(), "p", quota); {
			case err == nil:
				admitted.Add(1)
			case errors.Is(err, ratelimit.ErrQuota):
				rejected.Add(1)
			default:
				failed.Add(1)
			}
		}()
	}
	wg.Wait()

	assert.EqualValues(t, quota, admitted.Load(), "exactly the quota is admitted")
	assert.EqualValues(t, attempts-quota, rejected.Load())
	assert.Zero(t, failed.Load(), "no attempt fails with a database error")
	assert.Equal(t, quota, storedTotal(t, openStoreAt(t, dir).DB(), "p"), "the stored count equals the quota")
}

func TestTracker_ConcurrentAdmissionsEqualQuotaProperty(t *testing.T) {
	rng := rand.New(rand.NewSource(20261016))
	for round := range 6 {
		trackers := 1 + rng.Intn(4)
		quota := 1 + rng.Intn(8)
		attempts := quota + rng.Intn(12)
		dir := filepath.Join(t.TempDir(), "state")
		clock := newClock(epoch)
		all := make([]*ratelimit.Tracker, 0, trackers)
		for i := range trackers {
			all = append(all, ratelimit.NewTracker(openStoreAt(t, dir).DB(),
				ratelimit.WithTrackerClock(clock.Now), ratelimit.WithSessionID(fmt.Sprintf("r%d-%d", round, i))))
		}
		var admitted atomic.Int64
		var wg sync.WaitGroup

		for i := range attempts {
			wg.Add(1)
			go func() {
				defer wg.Done()
				if all[i%trackers].Admit(context.Background(), "p", quota) == nil {
					admitted.Add(1)
				}
			}()
		}
		wg.Wait()

		assert.EqualValues(t, quota, admitted.Load(), "round %d: %d trackers, quota %d, %d attempts", round, trackers, quota, attempts)
		assert.Equal(t, quota, storedTotal(t, openStoreAt(t, dir).DB(), "p"), "round %d: stored count", round)
	}
}

func TestTracker_ProviderIDsWithSQLMetacharactersRoundTrip(t *testing.T) {
	e := newEnv(t, nil)
	ids := []string{
		"'; DROP TABLE usage_daily; --",
		`a"b`,
		"%",
		"_",
		`back\slash`,
		"名前-провайдер",
		"x') OR ('1'='1",
	}
	rng := rand.New(rand.NewSource(7))
	alphabet := []rune(`'";-%_\ abcXYZ09?()=*,.` + "\t\n名")
	for range 20 {
		id := make([]rune, 1+rng.Intn(12))
		for i := range id {
			id[i] = alphabet[rng.Intn(len(alphabet))]
		}
		ids = append(ids, string(id))
	}
	want := map[string]int{}
	for i, id := range ids {
		want[id] = 1 + i%3
	}

	for id, n := range want {
		admitAll(t, e.tracker, id, 0, n)
	}

	for id, n := range want {
		row := countsOf(t, e.tracker, "s-main", id)
		assert.Equal(t, n, row.RequestsToday, "id %q", id)
		assert.Equal(t, n, row.RequestsSession, "id %q", id)
		assert.Equal(t, n, storedTotal(t, e.store.DB(), id), "id %q", id)
	}
	rows, err := e.tracker.Usage(context.Background(), "s-main")
	require.NoError(t, err)
	assert.Len(t, rows, len(want), "no id leaks into another row")
}

func TestTracker_ClosedDatabaseFailsClosed(t *testing.T) {
	forbidden := []string{"INSERT", "SELECT", "UPDATE", "VALUES", "ON CONFLICT", "usage_daily"}
	t.Run("closed database", func(t *testing.T) {
		e := newEnv(t, nil)
		require.NoError(t, e.tracker.Admit(context.Background(), "p", 5), "the tracker works before the failure")
		require.NoError(t, e.store.Close())

		err := e.tracker.Admit(context.Background(), "p", 5)

		require.Error(t, err, "no request is admitted without the count being stored")
		assert.NotErrorIs(t, err, ratelimit.ErrNotImplemented)
		var rej *ratelimit.Rejection
		assert.False(t, errors.As(err, &rej), "a database failure is not a quota rejection")
		for _, word := range forbidden {
			assert.NotContains(t, err.Error(), word, "the error text carries no query text")
		}
	})
	t.Run("missing table", func(t *testing.T) {
		e := newEnv(t, nil)
		require.NoError(t, e.tracker.Admit(context.Background(), "p", 5), "the tracker works before the failure")
		_, err := e.store.DB().ExecContext(context.Background(), "DROP TABLE usage_daily")
		require.NoError(t, err)

		err = e.tracker.Admit(context.Background(), "p", 5)

		require.Error(t, err)
		var rej *ratelimit.Rejection
		assert.False(t, errors.As(err, &rej))
		for _, word := range forbidden[:5] {
			assert.NotContains(t, err.Error(), word, "the error text carries no query text")
		}
	})
}

func TestTracker_UsageAndRecordFailureReportDatabaseErrors(t *testing.T) {
	e := newEnv(t, nil)
	ctx := context.Background()
	require.NoError(t, e.tracker.Admit(ctx, "p", 0))
	require.NoError(t, e.tracker.RecordFailure(ctx, "p", "error"))
	require.NoError(t, e.store.Close())

	_, usageErr := e.tracker.Usage(ctx, "s-main")
	failureErr := e.tracker.RecordFailure(ctx, "p", "error")

	require.Error(t, usageErr)
	require.Error(t, failureErr)
	assert.NotContains(t, usageErr.Error(), "SELECT")
	assert.NotContains(t, failureErr.Error(), "INSERT")
}

func TestTracker_CancelledContextAdmitsNothing(t *testing.T) {
	e := newEnv(t, nil)
	require.NoError(t, e.tracker.Admit(context.Background(), "p", 5))
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	err := e.tracker.Admit(ctx, "p", 5)

	require.Error(t, err)
	assert.ErrorIs(t, err, context.Canceled)
	assert.Equal(t, 1, storedTotal(t, e.store.DB(), "p"), "an attempt on an ended context is not counted")
}

func TestTracker_SessionID(t *testing.T) {
	store := openStore(t)

	explicit := ratelimit.NewTracker(store.DB(), ratelimit.WithSessionID("fixed-id"))
	first := ratelimit.NewTracker(store.DB())
	second := ratelimit.NewTracker(store.DB())

	assert.Equal(t, "fixed-id", explicit.SessionID())
	assert.NotEmpty(t, first.SessionID(), "a session id is generated")
	assert.Equal(t, first.SessionID(), first.SessionID(), "the generated id is stable")
	assert.NotEqual(t, first.SessionID(), second.SessionID(), "each tracker gets its own id")
}

func TestTracker_NewTrackerFromStoreCountsInTheStore(t *testing.T) {
	store := openStore(t)
	tr := ratelimit.NewTrackerFromStore(store)

	require.NoError(t, tr.Admit(context.Background(), "p", 0))

	assert.Equal(t, 1, storedTotal(t, store.DB(), "p"))
	assert.Equal(t, 1, countsOf(t, tr, tr.SessionID(), "p").RequestsSession)
}

func TestTracker_FailureKeepsLatestReasonWithUTCTime(t *testing.T) {
	zone := time.FixedZone("UTC-5", -5*3600)
	// EN: 10:00 UTC
	// RU: 10:00 по UTC
	clock := newClock(time.Date(2026, 10, 16, 5, 0, 0, 0, zone))
	store := openStore(t)
	tr := ratelimit.NewTracker(store.DB(), ratelimit.WithTrackerClock(clock.Now), ratelimit.WithSessionID("s"))
	ctx := context.Background()
	require.NoError(t, tr.RecordFailure(ctx, "p", "timeout"))
	clock.Advance(90 * time.Second)
	require.NoError(t, tr.RecordFailure(ctx, "p", "rate-limit"))

	failure := countsOf(t, tr, "s", "p").LastFailure

	require.NotNil(t, failure, "a provider with only a failure is listed")
	assert.Equal(t, "rate-limit", failure.Reason, "the latest failure wins")
	assert.True(t, failure.At.Equal(epoch.Add(90*time.Second)), "got %s", failure.At)
	assert.Equal(t, time.UTC, failure.At.Location())
	row := countsOf(t, tr, "s", "p")
	assert.Zero(t, row.RequestsToday)
	assert.Zero(t, row.RequestsSession)
}

func TestTracker_ProviderWithoutFailureHasNilLastFailure(t *testing.T) {
	e := newEnv(t, nil)
	require.NoError(t, e.tracker.Admit(context.Background(), "p", 0))

	row := countsOf(t, e.tracker, "s-main", "p")

	assert.Nil(t, row.LastFailure)
	assert.Equal(t, 1, row.RequestsToday)
}

func TestTracker_YesterdayIsNotCountedToday(t *testing.T) {
	e := newEnv(t, nil)
	e.clock.Set(epoch.Add(-24 * time.Hour))
	admitAll(t, e.tracker, "p", 0, 4)
	e.clock.Set(epoch)
	admitAll(t, e.tracker, "p", 0, 2)

	row := countsOf(t, e.tracker, "s-main", "p")

	assert.Equal(t, 2, row.RequestsToday)
	assert.Equal(t, 6, storedTotal(t, e.store.DB(), "p"))
}

func TestMigration_CreatesUsageTables(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "state")
	store := openStoreAt(t, dir)
	m := ratelimit.Migration()

	applied, err := store.Applied(context.Background(), "research_ratelimit")

	assert.Equal(t, "research_ratelimit", m.Module)
	require.NoError(t, err)
	assert.NotEmpty(t, applied)
	rows, qerr := store.DB().QueryContext(context.Background(), "SELECT name FROM sqlite_master WHERE type = 'table'")
	require.NoError(t, qerr)
	defer func() { _ = rows.Close() }()
	var tables []string
	for rows.Next() {
		var name string
		require.NoError(t, rows.Scan(&name))
		tables = append(tables, name)
	}
	require.NoError(t, rows.Err())
	sort.Strings(tables)
	for _, want := range []string{"usage_daily", "usage_session", "usage_failure"} {
		assert.Contains(t, strings.Join(tables, ","), want)
	}
	require.NoError(t, store.Close())
	again, err := openStoreAtErr(dir)
	require.NoError(t, err, "applying the migration twice is harmless")
	t.Cleanup(func() { _ = again.Close() })
}
