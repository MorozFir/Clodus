package provider

import (
	"errors"
	"time"
)

// EN: Sentinel errors that adapters return and the router classifies.
// RU: Сентинельные ошибки, которые возвращают адаптеры и классифицирует маршрутизатор.
var (
	ErrRateLimited    = errors.New("rate limited")
	ErrQuotaExhausted = errors.New("quota exhausted")
)

// EN: RateLimitError reports a rate limit with the delay the provider asked for; it satisfies errors.Is(err, ErrRateLimited).
// RU: RateLimitError сообщает об ограничении частоты с задержкой, которую запросил провайдер; удовлетворяет errors.Is(err, ErrRateLimited).
type RateLimitError struct {
	RetryAfter time.Duration
}

// EN: Error returns the error text.
// RU: Error возвращает текст ошибки.
func (e *RateLimitError) Error() string { return "rate limited" }

// EN: Is reports whether target is ErrRateLimited.
// RU: Is сообщает, является ли target значением ErrRateLimited.
func (e *RateLimitError) Is(target error) bool { return target == ErrRateLimited }
