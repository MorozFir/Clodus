package ratelimit

import (
	"context"
	"fmt"
	"time"

	"github.com/MorozFir/clodus/internal/research/router"
)

// EN: observePersistTimeout bounds the failure write that runs after the request context ended.
// RU: observePersistTimeout ограничивает запись сбоя, выполняемую после завершения контекста запроса.
const observePersistTimeout = 2 * time.Second

// EN: Observer returns the router observer that records the failure reason of every attempt through Observe. Served
// EN: attempts and cancelled requests are not provider failures and are skipped. The write runs on a context detached
// EN: from the request and bounded in time, so a cancelled request still stores the reason of a real failure.
// RU: Observer возвращает наблюдателя маршрутизатора, записывающего причину сбоя каждой попытки через Observe. Успешные
// RU: попытки и отмененные запросы не являются сбоями провайдера и пропускаются. Запись выполняется в контексте,
// RU: отсоединенном от запроса и ограниченном по времени, поэтому отмененный запрос все равно сохраняет причину сбоя.
func (l *Limiter) Observer() router.Observer {
	return func(ctx context.Context, a router.Attempt, o router.Outcome) error {
		if o.Reason == "" || o.Reason == router.ReasonCancelled {
			return nil
		}
		wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), observePersistTimeout)
		defer cancel()
		if err := l.Observe(wctx, a.Provider.ID, o.Reason); err != nil {
			return fmt.Errorf("record failure of provider %s: %w", a.Provider.ID, err)
		}
		return nil
	}
}
