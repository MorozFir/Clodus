package ratelimit

import (
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/tools"
	"github.com/MorozFir/clodus/internal/state"
)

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
		NewTrackerFromStore,
		func(limits map[string]Limit, t *Tracker) *Limiter { return NewLimiter(limits, t) },
		newReporter,
	),
	router.AsDecorator(newDecorator),
	state.AsMigration(Migration),
	tools.AsSubcommand(NewUsageCommand),
)
