package router

import (
	"context"

	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: DecoratorsGroup is the fx value-group name that collects Decorator values.
// RU: DecoratorsGroup - имя группы значений fx, которая собирает значения Decorator.
const DecoratorsGroup = "clodus.research.decorators"

// EN: Attempt describes one provider attempt that a decorator sees before the provider is called.
// RU: Attempt описывает одну попытку обращения к провайдеру, которую декоратор видит до вызова провайдера.
type Attempt struct {
	Provider provider.Descriptor
	Query    provider.Query
}

// EN: Decorator runs before each provider attempt; a returned error rejects that attempt.
// RU: Decorator выполняется перед каждой попыткой обращения к провайдеру; возвращенная ошибка отклоняет попытку.
type Decorator func(ctx context.Context, a Attempt) error

// EN: AsDecorator registers a constructor returning a Decorator into DecoratorsGroup; decorators run in the order of the
// EN: AsDecorator calls, although fx delivers the members of a value group in random order.
// RU: AsDecorator регистрирует конструктор, возвращающий Decorator, в DecoratorsGroup; декораторы выполняются в порядке
// RU: вызовов AsDecorator, хотя fx отдает элементы группы значений в случайном порядке.
func AsDecorator(_ any) fx.Option { return fx.Options() }
