package ratelimit

import (
	"context"

	"github.com/MorozFir/clodus/internal/research/router"
)

// EN: Observer returns the router observer that records the failure reason of every attempt through Observe.
// RU: Observer возвращает наблюдателя маршрутизатора, записывающего причину сбоя каждой попытки через Observe.
func (l *Limiter) Observer() router.Observer {
	return func(context.Context, router.Attempt, router.Outcome) error { return ErrNotImplemented }
}
