// EN: Package router routes a research query to the enabled providers of its class with fallback.
// RU: Пакет router направляет исследовательский запрос включенным провайдерам его класса с переходом к следующему при сбое.
package router

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"go.uber.org/fx"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/provider"
)

const (
	// EN: defaultTimeout is the attempt timeout used when the settings give none.
	// RU: defaultTimeout - таймаут попытки, используемый, когда настройки его не задают.
	defaultTimeout = 20 * time.Second
	// EN: maxRetryDelay caps the wait before the single retry of a rate-limited attempt.
	// RU: maxRetryDelay ограничивает ожидание перед единственным повтором попытки с ограничением частоты.
	maxRetryDelay = 5 * time.Second
	// EN: currencyUSD is the currency of the estimated cost.
	// RU: currencyUSD - валюта оценки стоимости.
	currencyUSD = "USD"
)

// EN: Sentinel errors of the package.
// RU: Сентинельные ошибки пакета.
var (
	ErrAllFailed  = errors.New("all providers failed")
	ErrNoProvider = errors.New("no provider for class")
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
	ReasonCancelled      = "cancelled"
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

// EN: Error lists each provider and its reason; provider error text is never included.
// RU: Error перечисляет каждого провайдера и его причину; текст ошибок провайдеров не включается.
func (e *AllFailedError) Error() string {
	parts := make([]string, 0, len(e.Failures))
	for _, f := range e.Failures {
		parts = append(parts, f.Provider+": "+f.Reason)
	}
	return ErrAllFailed.Error() + ": " + strings.Join(parts, "; ")
}

// EN: Is reports whether target is ErrAllFailed.
// RU: Is сообщает, является ли target значением ErrAllFailed.
func (e *AllFailedError) Is(target error) bool { return target == ErrAllFailed }

// EN: Router routes queries to providers.
// RU: Router направляет запросы провайдерам.
type Router struct {
	registry   *provider.Registry
	timeout    time.Duration
	decorators []Decorator
	observers  []Observer
	sleep      func(ctx context.Context, d time.Duration) error
	now        func() time.Time
}

// EN: Option configures a Router.
// RU: Option настраивает Router.
type Option func(*Router)

// EN: WithDecorators appends decorators that run before each provider attempt.
// RU: WithDecorators добавляет декораторы, которые выполняются перед каждой попыткой обращения к провайдеру.
func WithDecorators(d ...Decorator) Option {
	return func(r *Router) { r.decorators = append(r.decorators, d...) }
}

// EN: WithObservers appends observers that run after each provider attempt.
// RU: WithObservers добавляет наблюдателей, которые выполняются после каждой попытки обращения к провайдеру.
func WithObservers(o ...Observer) Option {
	return func(r *Router) { r.observers = append(r.observers, o...) }
}

// EN: WithSleep replaces the wait used between a rate-limited attempt and its retry.
// RU: WithSleep заменяет ожидание между попыткой с ограничением частоты и ее повтором.
func WithSleep(sleep func(ctx context.Context, d time.Duration) error) Option {
	return func(r *Router) { r.sleep = sleep }
}

// EN: WithClock replaces the clock that stamps items without a retrieval time.
// RU: WithClock заменяет часы, которыми проставляется время получения элементам без него.
func WithClock(now func() time.Time) Option {
	return func(r *Router) { r.now = now }
}

// EN: WithTimeout overrides the per-attempt timeout taken from the settings (tests use it to avoid second-long waits).
// RU: WithTimeout переопределяет таймаут попытки из настроек (тесты используют его, чтобы не ждать секундами).
func WithTimeout(d time.Duration) Option {
	return func(r *Router) { r.timeout = d }
}

// EN: New builds a Router over the registry.
// RU: New строит Router поверх реестра.
func New(reg *provider.Registry, settings rconfig.Settings, opts ...Option) *Router {
	r := &Router{
		registry: reg,
		timeout:  defaultTimeout,
		sleep:    sleepContext,
		now:      time.Now,
	}
	if settings.TimeoutSeconds > 0 {
		r.timeout = time.Duration(settings.TimeoutSeconds) * time.Second
	}
	for _, opt := range opts {
		opt(r)
	}
	return r
}

// EN: Params are the fx inputs of NewFromParams.
// RU: Params - входные данные fx для NewFromParams.
type Params struct {
	fx.In

	Registry   *provider.Registry
	Settings   rconfig.Settings
	Decorators []ordered         `group:"clodus.research.decorators"`
	Observers  []orderedObserver `group:"clodus.research.observers"`
}

// EN: NewFromParams builds a Router from the fx inputs; decorators are sorted by the order of their registration.
// RU: NewFromParams строит Router из входных данных fx; декораторы сортируются по порядку их регистрации.
func NewFromParams(p Params) *Router {
	members := append([]ordered(nil), p.Decorators...)
	sort.Slice(members, func(i, j int) bool { return members[i].seq < members[j].seq })
	decorators := make([]Decorator, 0, len(members))
	for _, m := range members {
		decorators = append(decorators, m.run)
	}
	observerMembers := append([]orderedObserver(nil), p.Observers...)
	sort.Slice(observerMembers, func(i, j int) bool { return observerMembers[i].seq < observerMembers[j].seq })
	observers := make([]Observer, 0, len(observerMembers))
	for _, m := range observerMembers {
		observers = append(observers, m.run)
	}
	return New(p.Registry, p.Settings, WithDecorators(decorators...), WithObservers(observers...))
}

// EN: sleepContext waits for d or until the context ends.
// RU: sleepContext ждет d или завершения контекста.
func sleepContext(ctx context.Context, d time.Duration) error {
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-timer.C:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("wait: %w", ctx.Err())
	}
}

// EN: Route sends the query to the enabled providers of its class until one serves it.
// RU: Route отправляет запрос включенным провайдерам его класса, пока один из них не обслужит его.
// EN: The items are capped at Query.Limit; a limit of 0 means no cap.
// RU: Число элементов ограничено Query.Limit; лимит 0 означает отсутствие ограничения.
func (r *Router) Route(ctx context.Context, q provider.Query) (Result, error) {
	providers := r.registry.Enabled(q.Class)
	if len(providers) == 0 {
		return Result{}, fmt.Errorf("%w %s", ErrNoProvider, q.Class)
	}
	var failures []Failure
	for _, p := range providers {
		if err := ctx.Err(); err != nil {
			return Result{}, fmt.Errorf("route %s query: %w", q.Class, err)
		}
		desc := p.Descriptor()
		resp, reason, err := r.tryProvider(ctx, p, desc, q)
		if err != nil {
			return Result{}, err
		}
		if reason != "" {
			failures = append(failures, Failure{Provider: desc.ID, Reason: reason})
			continue
		}
		return r.served(desc, q, resp, failures), nil
	}
	return Result{}, &AllFailedError{Failures: failures}
}

// EN: served builds the result of the provider that answered.
// RU: served строит результат провайдера, который ответил.
func (r *Router) served(desc provider.Descriptor, q provider.Query, resp provider.Response, failures []Failure) Result {
	src := resp.Items
	if q.Limit > 0 && len(src) > q.Limit {
		src = src[:q.Limit]
	}
	items := make([]provider.Item, len(src))
	for i, item := range src {
		item.Provider = desc.ID
		if item.RetrievedAt.IsZero() {
			item.RetrievedAt = r.now()
		}
		items[i] = item
	}
	notes := append([]string(nil), resp.Notes...)
	if q.Version != "" && !desc.SupportsVersions {
		notes = append(notes, "version-ignored:"+desc.ID)
	}
	res := Result{Items: items, ServedBy: desc.ID, Failures: failures, Notes: notes}
	res.Cost = estimatedCost(desc)
	return res
}

// EN: estimatedCost is the estimated cost of one served call of the provider; zero for providers without a per-call price.
// RU: estimatedCost - оценка стоимости одного обслуженного вызова провайдера; ноль для провайдеров без цены за вызов.
func estimatedCost(desc provider.Descriptor) Cost {
	if desc.Cost.Kind == provider.CostPerCall {
		return Cost{Amount: desc.Cost.PerCallUSD, Currency: currencyUSD}
	}
	return Cost{}
}

// EN: failureReasoner is implemented by decorator errors that name their own failure reason.
// RU: failureReasoner реализуют ошибки декораторов, сами называющие причину сбоя.
type failureReasoner interface{ FailureReason() string }

// EN: rejectionReason returns the reason named by a decorator error (also a wrapped one), or ReasonRejected.
// RU: rejectionReason возвращает причину, названную ошибкой декоратора (в том числе обернутой), либо ReasonRejected.
func rejectionReason(err error) string {
	var named failureReasoner
	if errors.As(err, &named) {
		if reason := named.FailureReason(); reason != "" {
			return reason
		}
	}
	return ReasonRejected
}

// EN: observe runs the observers of one finished attempt in registration order; the first error stops the chain.
// RU: observe выполняет наблюдателей одной завершенной попытки в порядке регистрации; первая ошибка прерывает цепочку.
func (r *Router) observe(ctx context.Context, a Attempt, o Outcome) error {
	for _, observer := range r.observers {
		if err := observer(ctx, a, o); err != nil {
			return fmt.Errorf("observe attempt of provider %s: %w", a.Provider.ID, err)
		}
	}
	return nil
}

// EN: tryProvider runs the attempts for one provider: the first attempt and, after a rate limit, one retry. Every attempt
// EN: is reported to the observers. It returns the response, or the failure reason when the provider did not serve, or an
// EN: error that ends the whole call.
// RU: tryProvider выполняет попытки для одного провайдера: первую и, после ограничения частоты, один повтор. О каждой
// RU: попытке сообщается наблюдателям. Возвращает ответ либо причину сбоя, если провайдер не обслужил, либо ошибку,
// RU: завершающую весь вызов.
func (r *Router) tryProvider(ctx context.Context, p provider.Provider, desc provider.Descriptor, q provider.Query) (provider.Response, string, error) {
	if q.Version != "" && !desc.SupportsVersions {
		q.Version = ""
	}
	retried := false
	for {
		resp, outcome, retryAfter, err := r.attempt(ctx, p, desc, q)
		if oerr := r.observeAttempt(ctx, Attempt{Provider: desc, Query: q}, outcome, err); oerr != nil {
			return provider.Response{}, "", oerr
		}
		if err != nil {
			return provider.Response{}, "", err
		}
		if outcome.Reason != ReasonRateLimited || retried {
			return resp, outcome.Reason, nil
		}
		retried = true
		if err := r.sleep(ctx, min(retryAfter, maxRetryDelay)); err != nil {
			return provider.Response{}, "", fmt.Errorf("wait before retry of provider %s: %w", desc.ID, err)
		}
	}
}

// EN: observeAttempt reports a finished attempt to the observers. An attempt that ended the call without reaching the
// EN: provider is not reported; one that ended it after the provider was called is, so that the external call is recorded.
// EN: The call error and the observer error are returned together.
// RU: observeAttempt сообщает наблюдателям о завершенной попытке. О попытке, завершившей вызов до обращения к провайдеру,
// RU: не сообщается; о завершившей его после обращения - сообщается, чтобы внешний вызов был записан. Ошибка вызова и
// RU: ошибка наблюдателя возвращаются вместе.
func (r *Router) observeAttempt(ctx context.Context, a Attempt, o Outcome, callErr error) error {
	if callErr != nil && !o.Called {
		return nil
	}
	oerr := r.observe(ctx, a, o)
	if oerr == nil || callErr == nil {
		return oerr
	}
	return errors.Join(callErr, oerr)
}

// EN: attempt runs the decorators and one provider call under the attempt timeout. The outcome carries the failure reason
// EN: of the provider (empty when it served); a non-nil error is the end of the whole call (the parent context ended).
// RU: attempt выполняет декораторы и один вызов провайдера с таймаутом попытки. Итог несет причину сбоя провайдера
// RU: (пусто, если он обслужил); ненулевая ошибка - завершение всего вызова (родительский контекст завершен).
func (r *Router) attempt(ctx context.Context, p provider.Provider, desc provider.Descriptor, q provider.Query) (resp provider.Response, outcome Outcome, retryAfter time.Duration, err error) {
	for _, decorate := range r.decorators {
		if derr := decorate(ctx, Attempt{Provider: desc, Query: q}); derr != nil {
			if cerr := ctx.Err(); cerr != nil {
				return provider.Response{}, Outcome{}, 0, fmt.Errorf("decorate attempt of provider %s: %w", desc.ID, cerr)
			}
			return provider.Response{}, Outcome{Reason: rejectionReason(derr)}, 0, nil
		}
	}
	attemptCtx, cancel := context.WithTimeout(ctx, max(r.timeout, desc.MinAttemptTimeout))
	defer cancel()
	resp, serr := p.Search(attemptCtx, q)
	if cerr := ctx.Err(); cerr != nil {
		return provider.Response{}, Outcome{Reason: ReasonCancelled, Called: true}, 0, fmt.Errorf("search with provider %s: %w", desc.ID, cerr)
	}
	if serr == nil {
		if len(resp.Items) == 0 {
			return provider.Response{}, Outcome{Reason: ReasonEmpty, Called: true}, 0, nil
		}
		return resp, Outcome{Called: true, Cost: estimatedCost(desc)}, 0, nil
	}
	reason, retryAfter := classify(attemptCtx, serr)
	return provider.Response{}, Outcome{Reason: reason, Called: true}, retryAfter, nil
}

// EN: classify maps a provider error to a failure reason and, for a rate limit, the delay the provider asked for.
// RU: classify переводит ошибку провайдера в причину сбоя и, для ограничения частоты, в запрошенную задержку.
func classify(attemptCtx context.Context, err error) (string, time.Duration) {
	var limited *provider.RateLimitError
	switch {
	case errors.Is(attemptCtx.Err(), context.DeadlineExceeded), errors.Is(err, context.DeadlineExceeded):
		return ReasonTimeout, 0
	case errors.As(err, &limited):
		return ReasonRateLimited, limited.RetryAfter
	case errors.Is(err, provider.ErrRateLimited):
		return ReasonRateLimited, 0
	case errors.Is(err, provider.ErrQuotaExhausted):
		return ReasonQuotaExhausted, 0
	default:
		return ReasonError, 0
	}
}

// EN: Module is the fx module of the router.
// RU: Module - fx-модуль маршрутизатора.
var Module = fx.Module("research-router", fx.Provide(NewFromParams))
