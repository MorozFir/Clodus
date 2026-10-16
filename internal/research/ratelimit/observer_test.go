package ratelimit_test

import (
	"context"
	"fmt"
	"math/rand"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/ratelimit"
	"github.com/MorozFir/clodus/internal/research/router"
)

// EN: observerEnv is an environment with a limiter whose observer is under test.
// RU: observerEnv - окружение с ограничителем, наблюдатель которого проверяется.
func observerEnv(t testing.TB) (*env, router.Observer) {
	t.Helper()
	e := newEnv(t, map[string]ratelimit.Limit{})
	return e, e.limiter.Observer()
}

// EN: A failed provider attempt (error, timeout, empty answer, HTTP 429, quota answer) is stored as the last failure of the
// EN: provider with the reason of the outcome and the time of the attempt.
// RU: Неудачная попытка обращения к провайдеру (ошибка, таймаут, пустой ответ, HTTP 429, ответ о квоте) сохраняется как
// RU: последний сбой провайдера с причиной исхода и временем попытки.
func TestLimiterObserver_RecordsProviderFailureReason(t *testing.T) {
	for _, reason := range []string{
		router.ReasonError, router.ReasonTimeout, router.ReasonRateLimited, router.ReasonQuotaExhausted, router.ReasonEmpty,
	} {
		t.Run(reason, func(t *testing.T) {
			e, observe := observerEnv(t)

			err := observe(context.Background(), attemptOf("a"), router.Outcome{Reason: reason, Called: true})

			require.NoError(t, err)
			failure := countsOf(t, e.tracker, "s-main", "a").LastFailure
			require.NotNil(t, failure)
			assert.Equal(t, reason, failure.Reason)
			assert.True(t, epoch.Equal(failure.At), "the failure carries the time of the attempt: %v", failure.At)
		})
	}
}

// EN: A rejection of a decorator (the attempt was not called) is stored with the reason of the rejection, the second
// EN: recording of the same reason by the decorator and by the observer leaves one row, and the observer consumes neither a
// EN: rate slot nor quota.
// RU: Отказ декоратора (попытка не вызывалась) сохраняется с причиной отказа, повторная запись той же причины декоратором
// RU: и наблюдателем оставляет одну строку, а наблюдатель не расходует ни слот частоты, ни квоту.
func TestLimiterObserver_RecordsRejectionReason(t *testing.T) {
	limits := map[string]ratelimit.Limit{"a": {Rate: 1, Interval: time.Hour, Quota: 10}}
	e := newEnv(t, limits)
	observe := e.limiter.Observer()
	decorate := e.limiter.Decorator()
	ctx := context.Background()
	require.NoError(t, decorate(ctx, attemptOf("a")), "the first attempt takes the only slot")
	rejection := decorate(ctx, attemptOf("a"))
	require.Error(t, rejection)
	reasoned, ok := rejection.(interface{ FailureReason() string })
	require.True(t, ok, "a rejection of the limiter names its reason")
	require.Equal(t, ratelimit.ReasonRateLimit, reasoned.FailureReason())

	require.NoError(t, observe(ctx, attemptOf("a"), router.Outcome{Reason: reasoned.FailureReason(), Called: false}))

	failure := countsOf(t, e.tracker, "s-main", "a").LastFailure
	require.NotNil(t, failure)
	assert.Equal(t, ratelimit.ReasonRateLimit, failure.Reason)
	var rows int
	require.NoError(t, e.store.DB().QueryRowContext(ctx, "SELECT COUNT(*) FROM usage_failure WHERE provider = ?", "a").Scan(&rows))
	assert.Equal(t, 1, rows, "one row per provider")
	assert.Equal(t, 1, storedTotal(t, e.store.DB(), "a"), "the observer counts no request")

	for _, reason := range []string{ratelimit.ReasonQuota, "secret-detected:github-pat", router.ReasonRejected} {
		require.NoError(t, observe(ctx, attemptOf("g"), router.Outcome{Reason: reason, Called: false}))
		stored := countsOf(t, e.tracker, "s-main", "g").LastFailure
		require.NotNil(t, stored)
		assert.Equal(t, reason, stored.Reason)
	}
	assert.Equal(t, 0, storedTotal(t, e.store.DB(), "g"), "a rejection consumes no quota")
}

// EN: When the decorator records its rejection and the observer then receives the outcome with the same reason, the provider
// EN: has one last failure with that reason.
// RU: Когда декоратор записал свой отказ, а затем наблюдатель получил исход с той же причиной, у провайдера один последний
// RU: сбой с этой причиной.
func TestLimiterObserver_RejectionRecordedByDecoratorAndObserverLeavesOneRow(t *testing.T) {
	limits := map[string]ratelimit.Limit{"a": {Rate: 1, Interval: time.Hour}}
	e := newEnv(t, limits)
	ctx := context.Background()
	decorate := e.limiter.Decorator()
	require.NoError(t, decorate(ctx, attemptOf("a")))
	rejection := decorate(ctx, attemptOf("a"))
	reasoned, ok := rejection.(interface{ FailureReason() string })
	require.True(t, ok, "a rejection of the limiter names its reason")
	e.clock.Advance(time.Minute)

	err := e.limiter.Observer()(ctx, attemptOf("a"), router.Outcome{Reason: reasoned.FailureReason(), Called: false})

	require.NoError(t, err)
	var rows int
	require.NoError(t, e.store.DB().QueryRowContext(ctx, "SELECT COUNT(*) FROM usage_failure WHERE provider = ?", "a").Scan(&rows))
	assert.Equal(t, 1, rows)
	failure := countsOf(t, e.tracker, "s-main", "a").LastFailure
	require.NotNil(t, failure)
	assert.Equal(t, ratelimit.ReasonRateLimit, failure.Reason)
	assert.True(t, epoch.Add(time.Minute).Equal(failure.At), "the observer write is the latest: %v", failure.At)
}

// EN: A served outcome (empty reason) and a cancelled outcome record nothing and leave an earlier failure in place.
// RU: Обслуженный исход (пустая причина) и отмененный исход ничего не записывают и оставляют прежний сбой на месте.
func TestLimiterObserver_IgnoresServedAndCancelledOutcomes(t *testing.T) {
	e, observe := observerEnv(t)
	ctx := context.Background()
	require.NoError(t, e.tracker.RecordFailure(ctx, "a", router.ReasonTimeout))
	e.clock.Advance(time.Minute)

	for _, outcome := range []router.Outcome{
		{Reason: "", Called: true},
		{Reason: router.ReasonCancelled, Called: true},
	} {
		require.NoError(t, observe(ctx, attemptOf("a"), outcome), "outcome %+v", outcome)
		require.NoError(t, observe(ctx, attemptOf("fresh"), outcome), "outcome %+v", outcome)
	}

	failure := countsOf(t, e.tracker, "s-main", "a").LastFailure
	require.NotNil(t, failure)
	assert.Equal(t, router.ReasonTimeout, failure.Reason, "an earlier failure stays")
	assert.True(t, epoch.Equal(failure.At), "and keeps its time")
	assert.False(t, hasRow(t, e.tracker, "s-main", "fresh"), "nothing is recorded for a provider that never failed")
}

// EN: The reason is stored although the request context has ended: the write runs on a detached, bounded context.
// RU: Причина сохраняется, хотя контекст запроса завершен: запись идет в отсоединенном ограниченном контексте.
func TestLimiterObserver_StoresReasonAfterRequestContextEnds(t *testing.T) {
	e, observe := observerEnv(t)
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	err := observe(ctx, attemptOf("a"), router.Outcome{Reason: router.ReasonError, Called: true})

	require.NoError(t, err)
	failure := countsOf(t, e.tracker, "s-main", "a").LastFailure
	require.NotNil(t, failure)
	assert.Equal(t, router.ReasonError, failure.Reason)
}

// EN: A storage error is returned to the router wrapped, so that it fails the call.
// RU: Ошибка хранилища возвращается маршрутизатору обернутой, чтобы завершить вызов.
func TestLimiterObserver_StorageErrorIsReturnedWrapped(t *testing.T) {
	e, observe := observerEnv(t)
	require.NoError(t, e.store.Close())

	err := observe(context.Background(), attemptOf("a"), router.Outcome{Reason: router.ReasonError, Called: true})

	require.Error(t, err)
	assert.NotErrorIs(t, err, ratelimit.ErrNotImplemented)
	assert.Contains(t, err.Error(), "record failure", "the storage error is wrapped with its context")
}

// EN: For any sequence of outcomes, the stored last failure of each provider is the reason of its last outcome whose reason
// EN: is neither empty nor cancelled (none when there was no such outcome) and a stored reason is never empty.
// RU: Для любой последовательности исходов сохраненный последний сбой каждого провайдера - причина его последнего исхода,
// RU: причина которого не пуста и не равна cancelled (нет сбоя, если такого исхода не было), а сохраненная причина не пуста.
func TestLimiterObserver_PropertyLastFailureIsLastRealReason(t *testing.T) {
	rng := rand.New(rand.NewSource(20261016))
	reasons := []string{"", router.ReasonCancelled, router.ReasonError, router.ReasonTimeout, ratelimit.ReasonRateLimit, "secret-detected:rule-1"}
	e, observe := observerEnv(t)
	ctx := context.Background()
	for iteration := range 30 {
		want := map[string]string{}
		ids := []string{fmt.Sprintf("p%d-a", iteration), fmt.Sprintf("p%d-b", iteration), fmt.Sprintf("p%d-c", iteration)}
		for range 1 + rng.Intn(12) {
			id := ids[rng.Intn(len(ids))]
			reason := reasons[rng.Intn(len(reasons))]
			require.NoError(t, observe(ctx, attemptOf(id), router.Outcome{Reason: reason, Called: rng.Intn(2) == 0}))
			if reason != "" && reason != router.ReasonCancelled {
				want[id] = reason
			}
		}
		for _, id := range ids {
			if expected, failed := want[id]; failed {
				failure := countsOf(t, e.tracker, "s-main", id).LastFailure
				require.NotNil(t, failure, "iteration %d provider %s", iteration, id)
				assert.Equal(t, expected, failure.Reason, "iteration %d provider %s", iteration, id)
				assert.NotEmpty(t, failure.Reason)
			} else {
				assert.False(t, hasRow(t, e.tracker, "s-main", id), "iteration %d provider %s has no failure", iteration, id)
			}
		}
	}
}
