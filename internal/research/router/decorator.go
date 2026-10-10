package router

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"sync/atomic"

	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: DecoratorsGroup is the fx value-group name that collects Decorator values.
// RU: DecoratorsGroup - имя группы значений fx, которая собирает значения Decorator.
const DecoratorsGroup = "clodus.research.decorators"

// EN: ErrInvalidDecorator marks a constructor that AsDecorator cannot register.
// RU: ErrInvalidDecorator помечает конструктор, который AsDecorator не может зарегистрировать.
var ErrInvalidDecorator = errors.New("invalid decorator constructor")

// EN: Attempt describes one provider attempt that a decorator sees before the provider is called.
// RU: Attempt описывает одну попытку обращения к провайдеру, которую декоратор видит до вызова провайдера.
type Attempt struct {
	Provider provider.Descriptor
	Query    provider.Query
}

// EN: Decorator runs before each provider attempt; a returned error rejects that attempt.
// RU: Decorator выполняется перед каждой попыткой обращения к провайдеру; возвращенная ошибка отклоняет попытку.
type Decorator func(ctx context.Context, a Attempt) error

// EN: sequence numbers the AsDecorator calls so that registration order survives the shuffling of fx value groups.
// RU: sequence нумерует вызовы AsDecorator, чтобы порядок регистрации пережил перемешивание групп значений fx.
var sequence atomic.Uint64

// EN: ordered is a decorator with the sequence number of its AsDecorator call; it is the member type of the fx group.
// RU: ordered - декоратор с порядковым номером его вызова AsDecorator; это тип элементов группы fx.
type ordered struct {
	seq uint64
	run Decorator
}

var (
	decoratorType = reflect.TypeFor[Decorator]()
	orderedType   = reflect.TypeFor[ordered]()
	errorType     = reflect.TypeFor[error]()
)

// EN: AsDecorator registers a constructor returning a Decorator into DecoratorsGroup; decorators run in the order of the
// EN: AsDecorator calls, although fx delivers the members of a value group in random order.
// RU: AsDecorator регистрирует конструктор, возвращающий Decorator, в DecoratorsGroup; декораторы выполняются в порядке
// RU: вызовов AsDecorator, хотя fx отдает элементы группы значений в случайном порядке.
// EN: A constructor that returns a nil Decorator makes the application fail to build with ErrInvalidDecorator.
// RU: Конструктор, вернувший nil вместо Decorator, приводит к ошибке построения приложения с ErrInvalidDecorator.
func AsDecorator(ctor any) fx.Option {
	fn := reflect.ValueOf(ctor)
	typ := fn.Type()
	if fn.Kind() != reflect.Func || typ.NumOut() == 0 || typ.NumOut() > 2 || typ.Out(0) != decoratorType ||
		(typ.NumOut() == 2 && typ.Out(1) != errorType) {
		return fx.Error(fmt.Errorf("as decorator: constructor must be a function returning Decorator and optionally error: %w", ErrInvalidDecorator))
	}
	seq := sequence.Add(1)
	outs := []reflect.Type{orderedType, errorType}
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
		run, _ := results[0].Interface().(Decorator)
		if run == nil && errResult.IsNil() {
			errResult = reflect.ValueOf(fmt.Errorf("decorator constructor returned a nil decorator: %w", ErrInvalidDecorator))
		}
		return []reflect.Value{reflect.ValueOf(ordered{seq: seq, run: run}), errResult}
	})
	return fx.Provide(fx.Annotate(wrapped.Interface(), fx.ResultTags(`group:"`+DecoratorsGroup+`"`)))
}

// EN: inTypes lists the parameter types of a function type.
// RU: inTypes перечисляет типы параметров функционального типа.
func inTypes(t reflect.Type) []reflect.Type {
	in := make([]reflect.Type, 0, t.NumIn())
	for i := range t.NumIn() {
		in = append(in, t.In(i))
	}
	return in
}
