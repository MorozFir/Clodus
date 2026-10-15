package ratelimit

import (
	"context"
	"errors"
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
func (r *Rejection) Error() string { return "" }

// EN: FailureReason returns the failure reason that the router records.
// RU: FailureReason возвращает причину сбоя, которую записывает маршрутизатор.
func (r *Rejection) FailureReason() string { return "" }

// EN: Is reports whether target is ErrRateLimit or ErrQuota matching the reason.
// RU: Is сообщает, является ли target значением ErrRateLimit или ErrQuota, соответствующим причине.
func (r *Rejection) Is(_ error) bool { return false }

// EN: Limiter is the router decorator that applies the limits.
// RU: Limiter - декоратор маршрутизатора, применяющий ограничения.
type Limiter struct{}

// EN: LimiterOption configures a Limiter.
// RU: LimiterOption настраивает Limiter.
type LimiterOption func(*Limiter)

// EN: WithClock replaces the clock of the limiter.
// RU: WithClock заменяет часы ограничителя.
func WithClock(_ func() time.Time) LimiterOption { return func(*Limiter) {} }

// EN: WithSleep replaces the wait for a free slot.
// RU: WithSleep заменяет ожидание свободного слота.
func WithSleep(_ func(ctx context.Context, d time.Duration) error) LimiterOption {
	return func(*Limiter) {}
}

// EN: NewLimiter builds a Limiter over the resolved limits and the tracker.
// RU: NewLimiter строит Limiter поверх итоговых ограничений и трекера.
func NewLimiter(_ map[string]Limit, _ *Tracker, _ ...LimiterOption) *Limiter { return &Limiter{} }

// EN: Decorator returns the router decorator.
// RU: Decorator возвращает декоратор маршрутизатора.
func (l *Limiter) Decorator() router.Decorator {
	return func(context.Context, router.Attempt) error { return ErrNotImplemented }
}

// EN: Observe records the failure reason of an attempt; an empty reason is ignored.
// RU: Observe записывает причину сбоя попытки; пустая причина игнорируется.
func (l *Limiter) Observe(_ context.Context, _, _ string) error { return ErrNotImplemented }
