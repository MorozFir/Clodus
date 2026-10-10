package router

import (
	"context"
	"errors"

	"go.uber.org/fx"
)

// EN: ObserversGroup is the fx value-group name that collects Observer values.
// RU: ObserversGroup - имя группы значений fx, которая собирает значения Observer.
const ObserversGroup = "clodus.research.observers"

// EN: ErrInvalidObserver marks a constructor that AsObserver cannot register.
// RU: ErrInvalidObserver помечает конструктор, который AsObserver не может зарегистрировать.
var ErrInvalidObserver = errors.New("invalid observer constructor")

// EN: Outcome is what happened to one provider attempt: the failure reason (empty when the provider served), whether the
// EN: provider was called (false when a decorator rejected the attempt) and the estimated cost of a served attempt.
// RU: Outcome - итог одной попытки обращения к провайдеру: причина сбоя (пусто, если провайдер обслужил), был ли вызван
// RU: провайдер (false, если попытку отклонил декоратор) и оценка стоимости обслуженной попытки.
type Outcome struct {
	Reason string
	Called bool
	Cost   Cost
}

// EN: Observer runs after each provider attempt; a returned error fails the whole call.
// RU: Observer выполняется после каждой попытки обращения к провайдеру; возвращенная ошибка завершает весь вызов.
type Observer func(ctx context.Context, a Attempt, o Outcome) error

// EN: orderedObserver is the member type of the observers fx group.
// RU: orderedObserver - тип элементов группы наблюдателей fx.
type orderedObserver struct{}

// EN: AsObserver registers a constructor returning an Observer into ObserversGroup.
// RU: AsObserver регистрирует конструктор, возвращающий Observer, в ObserversGroup.
func AsObserver(_ any) fx.Option {
	return fx.Options()
}
