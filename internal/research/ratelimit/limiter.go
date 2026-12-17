package ratelimit

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"sync"
	"time"

	"github.com/MorozFir/clodus/internal/research/router"
)

// EN: Failure reasons of a rejected attempt.
// RU: Причины сбоя отклоненной попытки.
const (
	ReasonRateLimit = "rate-limit"
	ReasonQuota     = "quota"
)

// EN: Sentinel errors that a Rejection matches with errors.Is.
// RU: Сентинельные ошибки, которым соответствует Rejection в errors.Is.
var (
	ErrRateLimit = errors.New("rate limit")
	ErrQuota     = errors.New("daily quota exhausted")
)

// EN: Rejection is the error of an attempt that the limiter did not admit.
// RU: Rejection - ошибка попытки, которую ограничитель не допустил.
type Rejection struct {
	Reason string
}

// EN: Error returns the error text.
// RU: Error возвращает текст ошибки.
func (r *Rejection) Error() string { return "attempt skipped: " + r.Reason }

// EN: FailureReason returns the failure reason that the router records.
// RU: FailureReason возвращает причину сбоя, которую записывает маршрутизатор.
func (r *Rejection) FailureReason() string { return r.Reason }

// EN: Is reports whether target is ErrRateLimit or ErrQuota matching the reason.
// RU: Is сообщает, является ли target значением ErrRateLimit или ErrQuota, соответствующим причине.
func (r *Rejection) Is(target error) bool {
	switch target {
	case ErrRateLimit:
		return r.Reason == ReasonRateLimit
	case ErrQuota:
		return r.Reason == ReasonQuota
	}
	return false
}

// EN: Limiter is the router decorator that applies the limits: a sliding window per provider in memory and the daily
// EN: quota in the state database.
// RU: Limiter - декоратор маршрутизатора, применяющий ограничения: скользящее окно по провайдеру в памяти и дневную
// RU: квоту в базе состояния.
type Limiter struct {
	limits  map[string]Limit
	tracker *Tracker
	now     func() time.Time
	sleep   func(ctx context.Context, d time.Duration) error

	mu      sync.Mutex
	windows map[string][]time.Time
}

// EN: LimiterOption configures a Limiter.
// RU: LimiterOption настраивает Limiter.
type LimiterOption func(*Limiter)

// EN: WithClock replaces the clock of the limiter.
// RU: WithClock заменяет часы ограничителя.
func WithClock(now func() time.Time) LimiterOption {
	return func(l *Limiter) {
		if now != nil {
			l.now = now
		}
	}
}

// EN: WithSleep replaces the wait for a free slot.
// RU: WithSleep заменяет ожидание свободного слота.
func WithSleep(sleep func(ctx context.Context, d time.Duration) error) LimiterOption {
	return func(l *Limiter) {
		if sleep != nil {
			l.sleep = sleep
		}
	}
}

// EN: NewLimiter builds a Limiter over the resolved limits and the tracker.
// RU: NewLimiter строит Limiter поверх итоговых ограничений и трекера.
func NewLimiter(limits map[string]Limit, t *Tracker, opts ...LimiterOption) *Limiter {
	l := &Limiter{
		limits:  maps.Clone(limits),
		tracker: t,
		now:     time.Now,
		sleep:   sleepContext,
		windows: map[string][]time.Time{},
	}
	for _, opt := range opts {
		opt(l)
	}
	return l
}

// EN: sleepContext waits for d or until the context ends and returns the context error in that case.
// RU: sleepContext ждет d или завершения контекста и в этом случае возвращает ошибку контекста.
func sleepContext(ctx context.Context, d time.Duration) error {
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return fmt.Errorf("sleep interrupted: %w", ctx.Err())
	case <-timer.C:
		return nil
	}
}

// EN: Decorator returns the router decorator. It runs before every provider attempt, including the retry after HTTP 429.
// RU: Decorator возвращает декоратор маршрутизатора. Он выполняется перед каждой попыткой обращения к провайдеру, в том
// RU: числе перед повтором после HTTP 429.
func (l *Limiter) Decorator() router.Decorator {
	return func(ctx context.Context, a router.Attempt) error { return l.admit(ctx, a.Provider.ID) }
}

// EN: admit takes a window slot (waiting up to MaxWait) and then counts the request against the daily quota.
// EN: A provider without a limit is counted only. A slot taken for an attempt that the quota or the database rejects
// EN: is released, so the rejected attempt consumes nothing.
// RU: admit занимает слот окна (ожидая не дольше MaxWait), а затем учитывает запрос в дневной квоте. Провайдер без
// RU: ограничения только учитывается. Слот, занятый для попытки, отклоненной квотой или базой, освобождается, поэтому
// RU: отклоненная попытка ничего не расходует.
func (l *Limiter) admit(ctx context.Context, id string) error {
	if err := ctx.Err(); err != nil {
		return fmt.Errorf("admit attempt of provider %s: %w", id, err)
	}
	limit, limited := l.limits[id]
	if !limited {
		return l.tracker.Admit(ctx, id, 0)
	}
	slot, err := l.takeSlot(ctx, id, limit)
	if err != nil {
		return err
	}
	if err := l.tracker.Admit(ctx, id, limit.Quota); err != nil {
		l.releaseSlot(id, slot)
		var rej *Rejection
		if errors.As(err, &rej) {
			l.recordRejection(ctx, id, rej.Reason)
		}
		return err
	}
	return nil
}

// EN: takeSlot reserves a slot of the sliding window of the provider and returns the instant of the slot. When the window
// EN: is full it waits for the oldest slot to expire if that takes at most MaxWait, otherwise it rejects the attempt.
// RU: takeSlot резервирует слот скользящего окна провайдера и возвращает момент слота. Если окно заполнено, ждет истечения
// RU: самого старого слота, когда это занимает не более MaxWait, иначе отклоняет попытку.
func (l *Limiter) takeSlot(ctx context.Context, id string, limit Limit) (time.Time, error) {
	var waited time.Duration
	deadline := l.now().Add(limit.MaxWait)
	for {
		wait, slot := l.reserve(id, limit)
		if wait == 0 {
			return slot, nil
		}
		if waited+wait > limit.MaxWait || l.now().Add(wait).After(deadline) {
			l.recordRejection(ctx, id, ReasonRateLimit)
			return time.Time{}, &Rejection{Reason: ReasonRateLimit}
		}
		if err := l.sleep(ctx, wait); err != nil {
			return time.Time{}, fmt.Errorf("wait for rate limit slot of provider %s: %w", id, err)
		}
		waited += wait
	}
}

// EN: reserve takes a slot when the window has a free one (wait 0) or returns how long until the oldest slot expires.
// RU: reserve занимает слот, если в окне есть свободный (wait 0), либо возвращает время до истечения старейшего слота.
func (l *Limiter) reserve(id string, limit Limit) (wait time.Duration, slot time.Time) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	window := l.windows[id]
	keep := 0
	for keep < len(window) && now.Sub(window[keep]) >= limit.Interval {
		keep++
	}
	window = window[keep:]
	if len(window) >= limit.Rate {
		l.windows[id] = window
		return window[0].Add(limit.Interval).Sub(now), time.Time{}
	}
	l.windows[id] = append(window, now)
	return 0, now
}

// EN: releaseSlot removes the slot that was reserved at the given instant.
// RU: releaseSlot удаляет слот, зарезервированный в указанный момент.
func (l *Limiter) releaseSlot(id string, slot time.Time) {
	l.mu.Lock()
	defer l.mu.Unlock()
	window := l.windows[id]
	for i := len(window) - 1; i >= 0; i-- {
		if window[i].Equal(slot) {
			l.windows[id] = append(window[:i], window[i+1:]...)
			return
		}
	}
}

// EN: recordRejection stores the reason of a skip as the last failure of the provider. The skip itself is returned to
// EN: the router, so a failure to store the reason must not replace it and is dropped.
// RU: recordRejection сохраняет причину пропуска как последний сбой провайдера. Сам пропуск возвращается маршрутизатору,
// RU: поэтому ошибка сохранения причины не должна его подменять и отбрасывается.
func (l *Limiter) recordRejection(ctx context.Context, id, reason string) {
	_ = l.tracker.RecordFailure(ctx, id, reason)
}

// EN: Observe records the failure reason of an attempt; an empty reason is ignored.
// RU: Observe записывает причину сбоя попытки; пустая причина игнорируется.
func (l *Limiter) Observe(ctx context.Context, providerID, reason string) error {
	if reason == "" {
		return nil
	}
	return l.tracker.RecordFailure(ctx, providerID, reason)
}
