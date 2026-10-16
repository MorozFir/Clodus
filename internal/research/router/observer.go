package router

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"sync/atomic"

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

// EN: orderedObserver is the member type of the observers fx group: an observer with the sequence number of its AsObserver
// EN: call.
// RU: orderedObserver - тип элементов группы наблюдателей fx: наблюдатель с порядковым номером его вызова AsObserver.
type orderedObserver struct {
	seq uint64
	run Observer
}

// EN: observerSequence numbers the AsObserver calls so that registration order survives the shuffling of fx value groups.
// RU: observerSequence нумерует вызовы AsObserver, чтобы порядок регистрации пережил перемешивание групп значений fx.
var observerSequence atomic.Uint64

var (
	observerType        = reflect.TypeFor[Observer]()
	orderedObserverType = reflect.TypeFor[orderedObserver]()
)

// EN: AsObserver registers a constructor returning an Observer into ObserversGroup; observers run in the order of the
// EN: AsObserver calls. A constructor that returns a nil Observer makes the application fail to build with
// EN: ErrInvalidObserver.
// RU: AsObserver регистрирует конструктор, возвращающий Observer, в ObserversGroup; наблюдатели выполняются в порядке
// RU: вызовов AsObserver. Конструктор, вернувший nil вместо Observer, приводит к ошибке построения приложения с
// RU: ErrInvalidObserver.
func AsObserver(ctor any) fx.Option {
	fn := reflect.ValueOf(ctor)
	if fn.Kind() != reflect.Func {
		return fx.Error(fmt.Errorf("as observer: constructor must be a function returning Observer and optionally error: %w", ErrInvalidObserver))
	}
	typ := fn.Type()
	if typ.NumOut() == 0 || typ.NumOut() > 2 || typ.Out(0) != observerType ||
		(typ.NumOut() == 2 && typ.Out(1) != errorType) {
		return fx.Error(fmt.Errorf("as observer: constructor must be a function returning Observer and optionally error: %w", ErrInvalidObserver))
	}
	seq := observerSequence.Add(1)
	outs := []reflect.Type{orderedObserverType, errorType}
	wrapped := reflect.MakeFunc(reflect.FuncOf(inTypes(typ), outs, typ.IsVariadic()), func(args []reflect.Value) []reflect.Value {
		var results []reflect.Value
		if typ.IsVariadic() {
			results = fn.CallSlice(args)
		} else {
			results = fn.Call(args)
		}
		errResult := reflect.Zero(errorType)
		if len(results) == 2 {
			errResult = results[1]
		}
		run, _ := results[0].Interface().(Observer)
		if run == nil && errResult.IsNil() {
			errResult = reflect.ValueOf(fmt.Errorf("observer constructor returned a nil observer: %w", ErrInvalidObserver))
		}
		return []reflect.Value{reflect.ValueOf(orderedObserver{seq: seq, run: run}), errResult}
	})
	return fx.Provide(fx.Annotate(wrapped.Interface(), fx.ResultTags(`group:"`+ObserversGroup+`"`)))
}
