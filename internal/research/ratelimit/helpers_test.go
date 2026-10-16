package ratelimit_test

import (
	"context"
	"database/sql"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/state"
)

// EN: epoch is the instant the fake clocks start at: 2026-10-16 10:00:00 UTC.
// RU: epoch - момент, с которого начинаются поддельные часы: 2026-10-16 10:00:00 UTC.
var epoch = time.Date(2026, 10, 16, 10, 0, 0, 0, time.UTC)

// EN: fakeClock is a clock and a sleep that move only when the test says so.
// RU: fakeClock - часы и ожидание, которые двигаются только по указанию теста.
type fakeClock struct {
	mu    sync.Mutex
	now   time.Time
	slept []time.Duration
}

func newClock(start time.Time) *fakeClock { return &fakeClock{now: start} }

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *fakeClock) Set(t time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = t
}

func (c *fakeClock) Advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = c.now.Add(d)
}

// EN: Sleep advances the clock by d and records the wait; it returns the context error when the context has ended.
// RU: Sleep сдвигает часы на d и записывает ожидание; при завершенном контексте возвращает его ошибку.
func (c *fakeClock) Sleep(ctx context.Context, d time.Duration) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	c.slept = append(c.slept, d)
	c.now = c.now.Add(d)
	return nil
}

// EN: Slept returns the total of the recorded waits.
// RU: Slept возвращает сумму записанных ожиданий.
func (c *fakeClock) Slept() time.Duration {
	c.mu.Lock()
	defer c.mu.Unlock()
	var total time.Duration
	for _, d := range c.slept {
		total += d
	}
	return total
}

// EN: openStoreAt opens the state database in dir with the migration of the rate limiter.
// RU: openStoreAt открывает базу состояния в каталоге dir с миграцией ограничителя.
func openStoreAt(t testing.TB, dir string) *state.Store {
	t.Helper()
	store, err := state.Open(context.Background(), dir, ratelimit.Migration())
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	return store
}

// EN: openStore opens a state database in a fresh temporary directory.
// RU: openStore открывает базу состояния в новом временном каталоге.
func openStore(t testing.TB) *state.Store {
	t.Helper()
	return openStoreAt(t, filepath.Join(t.TempDir(), "state"))
}

// EN: env is a store with a tracker and a limiter that share one fake clock.
// RU: env - хранилище с трекером и ограничителем, использующими одни поддельные часы.
type env struct {
	store   *state.Store
	clock   *fakeClock
	tracker *ratelimit.Tracker
	limiter *ratelimit.Limiter
}

// EN: newEnv builds a store, a tracker with the session id "s-main" and a limiter over the limits.
// RU: newEnv строит хранилище, трекер с идентификатором сессии "s-main" и ограничитель поверх заданных ограничений.
func newEnv(t testing.TB, limits map[string]ratelimit.Limit) *env {
	t.Helper()
	return newEnvSleep(t, limits, nil)
}

// EN: newEnvSleep is newEnv with a custom wait; a nil wait advances the fake clock.
// RU: newEnvSleep - это newEnv с собственным ожиданием; nil-ожидание сдвигает поддельные часы.
func newEnvSleep(t testing.TB, limits map[string]ratelimit.Limit, sleep func(context.Context, time.Duration) error) *env {
	t.Helper()
	clock := newClock(epoch)
	if sleep == nil {
		sleep = clock.Sleep
	}
	store := openStore(t)
	tracker := ratelimit.NewTracker(store.DB(), ratelimit.WithTrackerClock(clock.Now), ratelimit.WithSessionID("s-main"))
	limiter := ratelimit.NewLimiter(limits, tracker, ratelimit.WithClock(clock.Now), ratelimit.WithSleep(sleep))
	return &env{store: store, clock: clock, tracker: tracker, limiter: limiter}
}

// EN: attemptOf builds the attempt of a provider.
// RU: attemptOf строит попытку обращения к провайдеру.
func attemptOf(id string) router.Attempt {
	return router.Attempt{
		Provider: provider.Descriptor{ID: id, Classes: []provider.Class{provider.ClassWeb}},
		Query:    provider.Query{Class: provider.ClassWeb, Text: "query"},
	}
}

// EN: countsOf returns the usage row of the provider for the session, failing when the provider has none.
// RU: countsOf возвращает строку использования провайдера для сессии и проваливает тест, если строки нет.
func countsOf(t testing.TB, tr *ratelimit.Tracker, session, id string) ratelimit.ProviderCounts {
	t.Helper()
	rows, err := tr.Usage(context.Background(), session)
	require.NoError(t, err)
	for _, row := range rows {
		if row.Provider == id {
			return row
		}
	}
	require.Failf(t, "provider has no usage row", "provider %q in %v", id, rows)
	return ratelimit.ProviderCounts{}
}

// EN: hasRow reports whether the usage of the session lists the provider.
// RU: hasRow сообщает, перечислен ли провайдер в использовании сессии.
func hasRow(t testing.TB, tr *ratelimit.Tracker, session, id string) bool {
	t.Helper()
	rows, err := tr.Usage(context.Background(), session)
	require.NoError(t, err)
	for _, row := range rows {
		if row.Provider == id {
			return true
		}
	}
	return false
}

// EN: storedTotal sums the daily counts stored for the provider over all days.
// RU: storedTotal суммирует сохраненные дневные счетчики провайдера за все дни.
func storedTotal(t testing.TB, db *sql.DB, id string) int {
	t.Helper()
	var total int
	require.NoError(t, db.QueryRowContext(context.Background(),
		"SELECT COALESCE(SUM(requests), 0) FROM usage_daily WHERE provider = ?", id).Scan(&total))
	return total
}

// EN: admitAll admits n requests of the provider and requires every one to be admitted.
// RU: admitAll допускает n запросов провайдера и требует, чтобы каждый был допущен.
func admitAll(t testing.TB, tr *ratelimit.Tracker, id string, quota, n int) {
	t.Helper()
	for range n {
		require.NoError(t, tr.Admit(context.Background(), id, quota))
	}
}

// EN: openStoreAtErr opens the state database in dir with the rate limiter migration and returns the error to the caller.
// RU: openStoreAtErr открывает базу состояния в каталоге dir с миграцией ограничителя и возвращает ошибку вызывающему.
func openStoreAtErr(dir string) (*state.Store, error) {
	return state.Open(context.Background(), dir, ratelimit.Migration())
}
