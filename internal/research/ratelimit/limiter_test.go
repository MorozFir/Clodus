package ratelimit_test

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/ratelimit"
)

func TestRejection_ReasonErrorAndSentinels(t *testing.T) {
	rate := error(&ratelimit.Rejection{Reason: ratelimit.ReasonRateLimit})
	quota := error(&ratelimit.Rejection{Reason: ratelimit.ReasonQuota})

	assert.Equal(t, "rate-limit", ratelimit.ReasonRateLimit)
	assert.Equal(t, "quota", ratelimit.ReasonQuota)
	assert.Contains(t, rate.Error(), "rate-limit")
	assert.Contains(t, quota.Error(), "quota")
	assert.ErrorIs(t, rate, ratelimit.ErrRateLimit)
	assert.NotErrorIs(t, rate, ratelimit.ErrQuota)
	assert.ErrorIs(t, quota, ratelimit.ErrQuota)
	assert.NotErrorIs(t, quota, ratelimit.ErrRateLimit)
	assert.NotErrorIs(t, error(&ratelimit.Rejection{Reason: "other"}), ratelimit.ErrQuota)

	var reasoned interface{ FailureReason() string }
	require.ErrorAs(t, fmt.Errorf("decorate: %w", rate), &reasoned, "the router reads the reason through errors.As")
	assert.Equal(t, "rate-limit", reasoned.FailureReason())
}

func TestLimiter_SlidingWindowAllowsNAndBlocksNPlusOne(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{"p": {Rate: 3, Interval: 10 * time.Second}})
	dec := e.limiter.Decorator()
	ctx := context.Background()

	for i := range 3 {
		require.NoError(t, dec(ctx, attemptOf("p")), "attempt %d of the window", i+1)
	}
	err := dec(ctx, attemptOf("p"))

	var rej *ratelimit.Rejection
	require.ErrorAs(t, err, &rej, "the fourth attempt is skipped")
	assert.Equal(t, ratelimit.ReasonRateLimit, rej.Reason)
	assert.ErrorIs(t, err, ratelimit.ErrRateLimit)
	e.clock.Advance(10*time.Second - time.Nanosecond)
	require.ErrorIs(t, dec(ctx, attemptOf("p")), ratelimit.ErrRateLimit, "the window is still full just before the interval ends")
	e.clock.Advance(time.Nanosecond)
	require.NoError(t, dec(ctx, attemptOf("p")), "the slot is free when one interval has passed")
	assert.Zero(t, e.clock.Slept(), "a limit without max wait never sleeps")
}

func TestLimiter_SlidingWindowSlotsExpireOneByOne(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{"p": {Rate: 2, Interval: 10 * time.Second}})
	dec := e.limiter.Decorator()
	ctx := context.Background()
	// EN: t+0
	// RU: момент t+0
	require.NoError(t, dec(ctx, attemptOf("p")))
	e.clock.Advance(4 * time.Second)
	// EN: t+4
	// RU: момент t+4
	require.NoError(t, dec(ctx, attemptOf("p")))
	// EN: t+10: the first slot expired, the second did not
	// RU: t+10: первый слот истек, второй нет
	e.clock.Advance(6 * time.Second)

	require.NoError(t, dec(ctx, attemptOf("p")), "one slot is free")
	require.ErrorIs(t, dec(ctx, attemptOf("p")), ratelimit.ErrRateLimit, "the slot of t+4 is still taken")
	// EN: t+14
	// RU: момент t+14
	e.clock.Advance(4 * time.Second)
	require.NoError(t, dec(ctx, attemptOf("p")), "the slot of t+4 expired")
}

func TestLimiter_LimitsAreKeptPerProvider(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{
		"a": {Rate: 1, Interval: time.Hour},
		"b": {Rate: 1, Interval: time.Hour},
	})
	dec := e.limiter.Decorator()
	ctx := context.Background()

	require.NoError(t, dec(ctx, attemptOf("a")))
	require.ErrorIs(t, dec(ctx, attemptOf("a")), ratelimit.ErrRateLimit)

	require.NoError(t, dec(ctx, attemptOf("b")), "the window of a does not limit b")
}

func TestLimiter_WaitsForSlotWithinMaxWait(t *testing.T) {
	t.Run("waits for the oldest slot", func(t *testing.T) {
		e := newEnv(t, map[string]ratelimit.Limit{"p": {Rate: 1, Interval: 3 * time.Second, MaxWait: 10 * time.Second}})
		dec := e.limiter.Decorator()
		ctx := context.Background()
		require.NoError(t, dec(ctx, attemptOf("p")))
		e.clock.Advance(time.Second)

		err := dec(ctx, attemptOf("p"))

		require.NoError(t, err, "the attempt waits instead of being skipped")
		assert.Equal(t, 2*time.Second, e.clock.Slept(), "it waits until the oldest slot expires")
		assert.Equal(t, 2, countsOf(t, e.tracker, "s-main", "p").RequestsToday, "the waited attempt is counted")
		require.NoError(t, dec(ctx, attemptOf("p")))
		assert.Equal(t, 5*time.Second, e.clock.Slept(), "the next attempt waits a full interval")
	})
	t.Run("a wait equal to max wait is allowed", func(t *testing.T) {
		e := newEnv(t, map[string]ratelimit.Limit{"p": {Rate: 1, Interval: 10 * time.Second, MaxWait: 10 * time.Second}})
		dec := e.limiter.Decorator()
		require.NoError(t, dec(context.Background(), attemptOf("p")))

		err := dec(context.Background(), attemptOf("p"))

		require.NoError(t, err)
		assert.Equal(t, 10*time.Second, e.clock.Slept())
	})
}

func TestLimiter_SkipsWithRateLimitBeyondMaxWait(t *testing.T) {
	t.Run("wait longer than max wait", func(t *testing.T) {
		e := newEnv(t, map[string]ratelimit.Limit{"p": {Rate: 1, Interval: 30 * time.Second, MaxWait: 10 * time.Second}})
		dec := e.limiter.Decorator()
		ctx := context.Background()
		require.NoError(t, dec(ctx, attemptOf("p")))
		// EN: the slot frees in 25 s
		// RU: слот освободится через 25 с
		e.clock.Advance(5 * time.Second)

		err := dec(ctx, attemptOf("p"))

		var rej *ratelimit.Rejection
		require.ErrorAs(t, err, &rej)
		assert.Equal(t, ratelimit.ReasonRateLimit, rej.Reason)
		assert.Zero(t, e.clock.Slept(), "the attempt is skipped without waiting")
		assert.Equal(t, 1, countsOf(t, e.tracker, "s-main", "p").RequestsToday)
	})
	t.Run("no max wait", func(t *testing.T) {
		e := newEnv(t, map[string]ratelimit.Limit{"p": {Rate: 1, Interval: time.Second}})
		dec := e.limiter.Decorator()
		require.NoError(t, dec(context.Background(), attemptOf("p")))

		err := dec(context.Background(), attemptOf("p"))

		require.ErrorIs(t, err, ratelimit.ErrRateLimit)
		assert.Zero(t, e.clock.Slept())
	})
}

func TestLimiter_RateLimitSkipConsumesNoQuota(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{"p": {Rate: 1, Interval: time.Hour, Quota: 5}})
	dec := e.limiter.Decorator()
	ctx := context.Background()
	require.NoError(t, dec(ctx, attemptOf("p")))

	for range 3 {
		require.ErrorIs(t, dec(ctx, attemptOf("p")), ratelimit.ErrRateLimit)
	}

	assert.Equal(t, 1, countsOf(t, e.tracker, "s-main", "p").RequestsToday, "skipped attempts consume no quota")
	assert.Equal(t, 1, storedTotal(t, e.store.DB(), "p"))
}

func TestLimiter_AdmittedAttemptConsumesQuotaUnit(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{"p": {Rate: 100, Interval: time.Minute, Quota: 2}})
	dec := e.limiter.Decorator()
	ctx := context.Background()

	require.NoError(t, dec(ctx, attemptOf("p")))
	assert.Equal(t, 1, countsOf(t, e.tracker, "s-main", "p").RequestsToday, "each admitted attempt consumes one unit")
	require.NoError(t, dec(ctx, attemptOf("p")))
	err := dec(ctx, attemptOf("p"))

	var rej *ratelimit.Rejection
	require.ErrorAs(t, err, &rej)
	assert.Equal(t, ratelimit.ReasonQuota, rej.Reason)
	assert.ErrorIs(t, err, ratelimit.ErrQuota)
	assert.Equal(t, 2, countsOf(t, e.tracker, "s-main", "p").RequestsToday)
}

func TestLimiter_QuotaRestartsOnNewUTCDay(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{"p": {Rate: 100, Interval: time.Minute, Quota: 1}})
	dec := e.limiter.Decorator()
	ctx := context.Background()
	require.NoError(t, dec(ctx, attemptOf("p")))
	require.ErrorIs(t, dec(ctx, attemptOf("p")), ratelimit.ErrQuota)

	e.clock.Set(time.Date(2026, 10, 17, 0, 0, 0, 0, time.UTC))

	require.NoError(t, dec(ctx, attemptOf("p")), "the provider is admitted on the next UTC day")
}

func TestLimiter_ContextEndDuringWaitReturnsContextError(t *testing.T) {
	limits := map[string]ratelimit.Limit{"p": {Rate: 1, Interval: time.Hour, MaxWait: time.Hour}}
	t.Run("canceled", func(t *testing.T) {
		ctx, cancel := context.WithCancel(context.Background())
		defer cancel()
		var waits atomic.Int32
		e := newEnvSleep(t, limits, func(ctx context.Context, _ time.Duration) error {
			waits.Add(1)
			cancel()
			return ctx.Err()
		})
		dec := e.limiter.Decorator()
		require.NoError(t, dec(context.Background(), attemptOf("p")))

		err := dec(ctx, attemptOf("p"))

		require.ErrorIs(t, err, context.Canceled)
		var rej *ratelimit.Rejection
		assert.False(t, errors.As(err, &rej), "the context error is not a rejection")
		assert.EqualValues(t, 1, waits.Load(), "the attempt was waiting for the slot")
		row := countsOf(t, e.tracker, "s-main", "p")
		assert.Nil(t, row.LastFailure, "the provider is not recorded as skipped")
		assert.Equal(t, 1, row.RequestsToday, "the abandoned attempt consumes nothing")
	})
	t.Run("deadline exceeded", func(t *testing.T) {
		e := newEnvSleep(t, limits, func(context.Context, time.Duration) error { return context.DeadlineExceeded })
		dec := e.limiter.Decorator()
		require.NoError(t, dec(context.Background(), attemptOf("p")))

		err := dec(context.Background(), attemptOf("p"))

		require.ErrorIs(t, err, context.DeadlineExceeded)
		var rej *ratelimit.Rejection
		assert.False(t, errors.As(err, &rej))
		assert.Nil(t, countsOf(t, e.tracker, "s-main", "p").LastFailure)
	})
	t.Run("already ended context", func(t *testing.T) {
		e := newEnv(t, limits)
		dec := e.limiter.Decorator()
		require.NoError(t, dec(context.Background(), attemptOf("p")))
		ctx, cancel := context.WithCancel(context.Background())
		cancel()

		err := dec(ctx, attemptOf("p"))

		require.ErrorIs(t, err, context.Canceled)
		assert.Equal(t, 1, storedTotal(t, e.store.DB(), "p"))
	})
}

func TestLimiter_ProviderWithoutLimitIsCountedOnly(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{"limited": {Rate: 1, Interval: time.Hour}})
	dec := e.limiter.Decorator()

	for i := range 50 {
		require.NoError(t, dec(context.Background(), attemptOf("free")), "attempt %d", i+1)
	}

	row := countsOf(t, e.tracker, "s-main", "free")
	assert.Equal(t, 50, row.RequestsToday)
	assert.Equal(t, 50, row.RequestsSession)
	assert.Nil(t, row.LastFailure)
	assert.Zero(t, e.clock.Slept())
}

func TestLimiter_RejectionsRecordLastFailure(t *testing.T) {
	t.Run("rate limit", func(t *testing.T) {
		e := newEnv(t, map[string]ratelimit.Limit{"p": {Rate: 1, Interval: time.Hour}})
		dec := e.limiter.Decorator()
		require.NoError(t, dec(context.Background(), attemptOf("p")))
		e.clock.Advance(time.Minute)

		require.ErrorIs(t, dec(context.Background(), attemptOf("p")), ratelimit.ErrRateLimit)

		failure := countsOf(t, e.tracker, "s-main", "p").LastFailure
		require.NotNil(t, failure)
		assert.Equal(t, "rate-limit", failure.Reason)
		assert.True(t, failure.At.Equal(epoch.Add(time.Minute)), "got %s", failure.At)
	})
	t.Run("quota", func(t *testing.T) {
		e := newEnv(t, map[string]ratelimit.Limit{"p": {Rate: 10, Interval: time.Hour, Quota: 1}})
		dec := e.limiter.Decorator()
		require.NoError(t, dec(context.Background(), attemptOf("p")))
		require.Nil(t, countsOf(t, e.tracker, "s-main", "p").LastFailure, "an admitted attempt records no failure")

		require.ErrorIs(t, dec(context.Background(), attemptOf("p")), ratelimit.ErrQuota)

		failure := countsOf(t, e.tracker, "s-main", "p").LastFailure
		require.NotNil(t, failure)
		assert.Equal(t, "quota", failure.Reason)
	})
}

func TestLimiter_DatabaseFailureRejectsTheAttempt(t *testing.T) {
	e := newEnv(t, map[string]ratelimit.Limit{"limited": {Rate: 5, Interval: time.Minute, Quota: 5}})
	dec := e.limiter.Decorator()
	require.NoError(t, dec(context.Background(), attemptOf("limited")))
	require.NoError(t, dec(context.Background(), attemptOf("free")))
	require.NoError(t, e.store.Close())

	errLimited := dec(context.Background(), attemptOf("limited"))
	errFree := dec(context.Background(), attemptOf("free"))

	require.Error(t, errLimited, "fail closed: no quota check, no request")
	require.Error(t, errFree, "an uncounted request is not admitted either")
	assert.NotErrorIs(t, errLimited, ratelimit.ErrNotImplemented)
}

func TestLimiter_ConcurrentCallsAdmitNoMoreThanRate(t *testing.T) {
	const (
		rate     = 5
		attempts = 30
	)
	e := newEnv(t, map[string]ratelimit.Limit{"p": {Rate: rate, Interval: time.Hour}})
	dec := e.limiter.Decorator()
	var admitted, skipped, failed atomic.Int64
	var wg sync.WaitGroup

	for range attempts {
		wg.Add(1)
		go func() {
			defer wg.Done()
			switch err := dec(context.Background(), attemptOf("p")); {
			case err == nil:
				admitted.Add(1)
			case errors.Is(err, ratelimit.ErrRateLimit):
				skipped.Add(1)
			default:
				failed.Add(1)
			}
		}()
	}
	wg.Wait()

	assert.EqualValues(t, rate, admitted.Load())
	assert.EqualValues(t, attempts-rate, skipped.Load())
	assert.Zero(t, failed.Load())
	assert.Equal(t, rate, countsOf(t, e.tracker, "s-main", "p").RequestsToday)
}

func TestLimiter_NeverAdmitsMoreThanNInAnyWindowProperty(t *testing.T) {
	rng := rand.New(rand.NewSource(20261016))
	for round := range 20 {
		n := 1 + rng.Intn(5)
		interval := time.Duration(1+rng.Intn(10)) * time.Second
		id := fmt.Sprintf("prop-%d", round)
		e := newEnv(t, map[string]ratelimit.Limit{id: {Rate: n, Interval: interval}})
		dec := e.limiter.Decorator()
		var admitted []time.Time

		for range 30 {
			e.clock.Advance(time.Duration(rng.Intn(int(2*interval/time.Millisecond)/n+1)) * time.Millisecond)
			now := e.clock.Now()
			inWindow := 0
			for _, at := range admitted {
				if now.Sub(at) < interval {
					inWindow++
				}
			}

			err := dec(context.Background(), attemptOf(id))

			if inWindow < n {
				require.NoError(t, err, "round %d: %d of %d slots taken at %s", round, inWindow, n, now)
				admitted = append(admitted, now)
			} else {
				require.ErrorIs(t, err, ratelimit.ErrRateLimit, "round %d: window full at %s", round, now)
			}
		}

		for _, start := range admitted {
			count := 0
			for _, at := range admitted {
				if !at.Before(start) && at.Sub(start) < interval {
					count++
				}
			}
			assert.LessOrEqual(t, count, n, "round %d: window starting at %s", round, start)
		}
		assert.Equal(t, len(admitted), countsOf(t, e.tracker, "s-main", id).RequestsToday, "round %d", round)
	}
}

func TestLimiter_NilLimitsMapCountsEverything(t *testing.T) {
	e := newEnv(t, nil)
	dec := e.limiter.Decorator()

	require.NoError(t, dec(context.Background(), attemptOf("p")))

	assert.Equal(t, 1, countsOf(t, e.tracker, "s-main", "p").RequestsToday)
}
