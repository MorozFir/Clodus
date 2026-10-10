package guard

import (
	"context"

	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/research/router"
)

// EN: observerSettings are the changeable parts of the audit observer.
// RU: observerSettings - изменяемые части наблюдателя аудита.
type observerSettings struct{}

// EN: ObserverOption changes how the audit observer is built.
// RU: ObserverOption изменяет способ построения наблюдателя аудита.
type ObserverOption func(*observerSettings)

// EN: NewAuditObserver writes one audit line per attempt that called an external provider.
// RU: NewAuditObserver пишет одну строку аудита на каждую попытку, вызвавшую внешнего провайдера.
func NewAuditObserver(_ *audit.Logger, _ *Policy, _ ...ObserverOption) router.Observer {
	return func(context.Context, router.Attempt, router.Outcome) error { return ErrNotImplemented }
}
