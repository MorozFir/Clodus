package guard

import (
	"context"
	"fmt"
	"time"

	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/research/router"
)

// EN: defaultPersistTimeout bounds the audit write that runs after the request context ended.
// RU: defaultPersistTimeout ограничивает запись аудита, выполняемую после завершения контекста запроса.
const defaultPersistTimeout = 2 * time.Second

// EN: statusOK is the audit status of a call that the provider served.
// RU: statusOK - статус аудита вызова, обслуженного провайдером.
const statusOK = "ok"

// EN: observerSettings are the changeable parts of the audit observer.
// RU: observerSettings - изменяемые части наблюдателя аудита.
type observerSettings struct {
	persistTimeout time.Duration
}

// EN: ObserverOption changes how the audit observer is built.
// RU: ObserverOption изменяет способ построения наблюдателя аудита.
type ObserverOption func(*observerSettings)

// EN: WithPersistTimeout bounds the audit write made on a context detached from the request (default 2 s).
// RU: WithPersistTimeout ограничивает запись аудита, выполняемую в контексте, отсоединенном от запроса (по умолчанию 2 с).
func WithPersistTimeout(d time.Duration) ObserverOption {
	return func(s *observerSettings) {
		if d > 0 {
			s.persistTimeout = d
		}
	}
}

// EN: NewAuditObserver writes one audit line per attempt that called an external provider. The line holds the tool, the
// EN: provider, a hash of the arguments, the status and the cost, never the query content.
// RU: NewAuditObserver пишет одну строку аудита на каждую попытку, вызвавшую внешнего провайдера. Строка содержит
// RU: инструмент, провайдера, хеш аргументов, статус и стоимость, но не содержимое запроса.
func NewAuditObserver(l *audit.Logger, p *Policy, opts ...ObserverOption) router.Observer {
	cfg := observerSettings{persistTimeout: defaultPersistTimeout}
	for _, opt := range opts {
		opt(&cfg)
	}
	return func(ctx context.Context, a router.Attempt, o router.Outcome) error {
		// EN: The local classification runs on a context detached from the request, so that a cancelled request does not
		// EN: turn a local provider into an external one.
		// RU: Локальная классификация выполняется в контексте, отсоединенном от запроса, чтобы отмена запроса не делала
		// RU: локального провайдера внешним.
		if !o.Called || p.IsLocal(context.WithoutCancel(ctx), a.Provider) {
			return nil
		}
		status := statusOK
		if o.Reason != "" {
			status = o.Reason
		}
		q := a.Query
		detached := context.WithoutCancel(ctx)
		persist, cancel := context.WithTimeout(detached, cfg.persistTimeout)
		defer cancel()
		err := l.Write(persist, audit.Event{
			Tool:     "research_" + string(q.Class) + "_search",
			ArgsHash: audit.HashArgs([]byte(fmt.Sprintf("%s\x00%s\x00%q\x00%q\x00%q", q.Class, a.Provider.ID, q.Text, q.Library, q.Version))),
			Status:   status,
			Provider: a.Provider.ID,
			CostUSD:  o.Cost.Amount,
		})
		if err != nil {
			return fmt.Errorf("write audit line of provider %s: %w", a.Provider.ID, err)
		}
		return nil
	}
}
