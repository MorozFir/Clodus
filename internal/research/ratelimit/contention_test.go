package ratelimit_test

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/ratelimit"
)

func TestLimiter_TotalWaitStaysWithinMaxWaitUnderContention(t *testing.T) {
	var e *env
	var waited time.Duration
	stolen := false
	e = newEnvSleep(t, map[string]ratelimit.Limit{"p": {Rate: 1, Interval: 3 * time.Second, MaxWait: 4 * time.Second}},
		func(ctx context.Context, d time.Duration) error {
			waited += d
			e.clock.Advance(d)
			if !stolen {
				// EN: a concurrent caller takes the slot that has just expired.
				// RU: параллельный вызов занимает только что освободившийся слот.
				stolen = true
				require.NoError(t, e.limiter.Decorator()(ctx, attemptOf("p")))
			}
			return nil
		})
	dec := e.limiter.Decorator()
	require.NoError(t, dec(context.Background(), attemptOf("p")))

	err := dec(context.Background(), attemptOf("p"))

	assert.LessOrEqual(t, waited, 4*time.Second, "an attempt must not wait longer than max_wait in total")
	require.ErrorIs(t, err, ratelimit.ErrRateLimit, "an attempt that would wait beyond max_wait is skipped")
}

func TestLimiter_TotalWaitOfOneAttemptIsBoundedByMaxWait(t *testing.T) {
	limits := map[string]ratelimit.Limit{"p": {Rate: 1, Interval: 3 * time.Second, MaxWait: 10 * time.Second}}
	var e *env
	var slept time.Duration
	e = newEnvSleep(t, limits, func(ctx context.Context, d time.Duration) error {
		slept += d
		e.clock.Advance(d)
		if slept < 30*time.Second {
			// EN: a concurrent attempt of another caller takes the slot that has just expired.
			// RU: параллельная попытка другого вызова занимает только что освободившийся слот.
			_ = e.limiter.Decorator()(ctx, attemptOf("p"))
		}
		return nil
	})
	dec := e.limiter.Decorator()
	require.NoError(t, dec(context.Background(), attemptOf("p")))

	err := dec(context.Background(), attemptOf("p"))

	assert.LessOrEqual(t, slept, 10*time.Second, "total wait of one attempt")
	assert.ErrorIs(t, err, ratelimit.ErrRateLimit)
}

func TestLimiter_LateCallerAmongFiveIsSkippedWithRateLimit(t *testing.T) {
	limits := map[string]ratelimit.Limit{"arxiv": {Rate: 1, Interval: 3 * time.Second, MaxWait: 10 * time.Second}}
	var e *env
	var slept time.Duration
	e = newEnvSleep(t, limits, func(ctx context.Context, d time.Duration) error {
		slept += d
		e.clock.Advance(d)
		if slept < 12*time.Second {
			// EN: the other waiters of the same provider take the freed slot one after another.
			// RU: остальные ожидающие того же провайдера по очереди занимают освободившийся слот.
			_ = e.limiter.Decorator()(ctx, attemptOf("arxiv"))
		}
		return nil
	})
	dec := e.limiter.Decorator()
	require.NoError(t, dec(context.Background(), attemptOf("arxiv")))

	err := dec(context.Background(), attemptOf("arxiv"))

	require.ErrorIs(t, err, ratelimit.ErrRateLimit, "the caller that cannot be served within max_wait is skipped")
	assert.LessOrEqual(t, slept, 10*time.Second, "the caller does not sleep beyond max_wait")
	row := countsOf(t, e.tracker, "s-main", "arxiv")
	require.NotNil(t, row.LastFailure)
	assert.Equal(t, ratelimit.ReasonRateLimit, row.LastFailure.Reason)
}
