// EN: Package router routes a research query to the enabled providers of its class with fallback.
// RU: Пакет router направляет исследовательский запрос включенным провайдерам его класса с переходом к следующему при сбое.
package router

import (
	"context"
	"errors"
	"time"

	"go.uber.org/fx"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: Sentinel errors of the package.
// RU: Сентинельные ошибки пакета.
var (
	ErrNotImplemented = errors.New("not implemented")
	ErrAllFailed      = errors.New("all providers failed")
	ErrNoProvider     = errors.New("no provider for class")
)

// EN: Failure reasons.
// RU: Причины сбоя.
const (
	ReasonError          = "error"
	ReasonTimeout        = "timeout"
	ReasonRateLimited    = "rate-limited"
	ReasonQuotaExhausted = "quota-exhausted"
	ReasonEmpty          = "empty"
	ReasonRejected       = "rejected"
)

// EN: Failure records why one provider did not serve the query.
// RU: Failure фиксирует, почему провайдер не обслужил запрос.
type Failure struct {
	Provider string
	Reason   string
}

// EN: Cost is the estimated cost of a call.
// RU: Cost - оценка стоимости вызова.
type Cost struct {
	Amount   float64
	Currency string
}

// EN: Result is the outcome of a routed query.
// RU: Result - итог маршрутизированного запроса.
type Result struct {
	Items    []provider.Item
	ServedBy string
	Failures []Failure
	Notes    []string
	Cost     Cost
}

// EN: AllFailedError reports that no provider served the query; it is returned as *AllFailedError.
// RU: AllFailedError сообщает, что ни один провайдер не обслужил запрос; возвращается как *AllFailedError.
type AllFailedError struct {
	Failures []Failure
}

// EN: Error lists each provider and its reason.
// RU: Error перечисляет каждого провайдера и его причину.
func (e *AllFailedError) Error() string { return "" }

// EN: Is reports whether target is ErrAllFailed.
// RU: Is сообщает, является ли target значением ErrAllFailed.
func (e *AllFailedError) Is(_ error) bool { return false }

// EN: Router routes queries to providers.
// RU: Router направляет запросы провайдерам.
type Router struct{}

// EN: Option configures a Router.
// RU: Option настраивает Router.
type Option func(*Router)

// EN: WithDecorators appends decorators that run before each provider attempt.
// RU: WithDecorators добавляет декораторы, которые выполняются перед каждой попыткой обращения к провайдеру.
func WithDecorators(_ ...Decorator) Option { return nil }

// EN: WithSleep replaces the wait used between a rate-limited attempt and its retry.
// RU: WithSleep заменяет ожидание между попыткой с ограничением частоты и ее повтором.
func WithSleep(_ func(ctx context.Context, d time.Duration) error) Option { return nil }

// EN: WithClock replaces the clock that stamps items without a retrieval time.
// RU: WithClock заменяет часы, которыми проставляется время получения элементам без него.
func WithClock(_ func() time.Time) Option { return nil }

// EN: WithTimeout overrides the per-attempt timeout taken from the settings (tests use it to avoid second-long waits).
// RU: WithTimeout переопределяет таймаут попытки из настроек (тесты используют его, чтобы не ждать секундами).
func WithTimeout(_ time.Duration) Option { return nil }

// EN: New builds a Router over the registry.
// RU: New строит Router поверх реестра.
func New(_ *provider.Registry, _ rconfig.Settings, _ ...Option) *Router { return &Router{} }

// EN: Params are the fx inputs of NewFromParams.
// RU: Params - входные данные fx для NewFromParams.
type Params struct {
	fx.In

	Registry   *provider.Registry
	Settings   rconfig.Settings
	Decorators []Decorator `group:"clodus.research.decorators"`
}

// EN: NewFromParams builds a Router from the fx inputs.
// RU: NewFromParams строит Router из входных данных fx.
func NewFromParams(_ Params) *Router { return &Router{} }

// EN: Route sends the query to the enabled providers of its class until one serves it.
// RU: Route отправляет запрос включенным провайдерам его класса, пока один из них не обслужит его.
func (r *Router) Route(_ context.Context, _ provider.Query) (Result, error) {
	return Result{}, ErrNotImplemented
}

// EN: Module is the fx module of the router; the implementation registers NewFromParams here.
// RU: Module - fx-модуль маршрутизатора; реализация регистрирует здесь NewFromParams.
var Module = fx.Module("research-router")
