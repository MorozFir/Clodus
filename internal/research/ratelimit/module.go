package ratelimit

import (
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/tools"
	"github.com/MorozFir/clodus/internal/state"
)

// EN: trackerParams are the fx inputs of newTracker.
// RU: trackerParams - входные данные fx для newTracker.
type trackerParams struct {
	fx.In

	Store *state.Store

	// EN: Session is the session id of the application graph shared with the tools service; optional.
	// RU: Session - идентификатор сессии графа приложения, общий с сервисом инструментов; необязателен.
	Session tools.SessionID `optional:"true"`
}

// EN: newTracker builds the tracker over the store and gives it the session id of the graph when there is one.
// RU: newTracker строит трекер поверх хранилища и задает ему идентификатор сессии графа, если он есть.
func newTracker(p trackerParams) *Tracker {
	if p.Session == "" {
		return NewTrackerFromStore(p.Store)
	}
	return NewTracker(p.Store.DB(), WithSessionID(string(p.Session)))
}

// EN: newReporter builds the reporter and binds it to the source of the usage command.
// RU: newReporter строит Reporter и привязывает его к источнику команды usage.
func newReporter(t *Tracker, limits map[string]Limit, reg *provider.Registry, src *Source) *Reporter {
	r := NewReporter(t, limits, reg)
	src.Bind(r)
	return r
}

// EN: newDecorator returns the decorator of the limiter. It takes the reporter as a dependency so that building the
// EN: router, which happens only for invocations that open the storage, also binds the reporter to the usage command.
// RU: newDecorator возвращает декоратор ограничителя. Он принимает Reporter как зависимость, поэтому построение
// RU: маршрутизатора, происходящее только для запусков с хранилищем, привязывает Reporter и к команде usage.
func newDecorator(l *Limiter, _ *Reporter) router.Decorator { return l.Decorator() }

// EN: Module is the fx module of the limiter: resolved limits, tracker, limiter, reporter, the router decorator, the
// EN: migration of the usage tables and the `research usage` subcommand.
// RU: Module - fx-модуль ограничителя: итоговые ограничения, трекер, ограничитель, Reporter, декоратор маршрутизатора,
// RU: миграция таблиц использования и подкоманда `research usage`.
var Module = fx.Module("research-ratelimit",
	fx.Provide(
		Resolve,
		NewSource,
		newTracker,
		func(limits map[string]Limit, t *Tracker) *Limiter { return NewLimiter(limits, t) },
		newReporter,
	),
	router.AsDecorator(newDecorator),
	router.AsObserver(func(l *Limiter) router.Observer { return l.Observer() }),
	state.AsMigration(Migration),
	tools.AsSubcommand(NewUsageCommand),
)
