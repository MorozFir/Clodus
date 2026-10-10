// EN: Package testutil holds provider doubles, resolvers, policies and storage helpers shared by the research tests.
// RU: Пакет testutil содержит двойники провайдеров, резолверы, политики и помощники хранилищ, общие для тестов исследований.
package testutil

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: FixedNow is the instant the fixed test clocks report.
// RU: FixedNow - момент, который сообщают фиксированные тестовые часы.
var FixedNow = time.Date(2026, 10, 10, 12, 0, 0, 0, time.UTC)

// EN: FixedClock returns a clock that always reports FixedNow.
// RU: FixedClock возвращает часы, которые всегда сообщают FixedNow.
func FixedClock() func() time.Time { return func() time.Time { return FixedNow } }

// EN: Handler is the behaviour of a Fake for one call.
// RU: Handler - поведение Fake при одном вызове.
type Handler func(ctx context.Context, q provider.Query) (provider.Response, error)

// EN: Succeed answers with n items whose provider field and timestamp are left for the router to fill.
// RU: Succeed отвечает n элементами, у которых поле провайдера и время оставлены для заполнения маршрутизатором.
func Succeed(id string, n int) Handler {
	return func(context.Context, provider.Query) (provider.Response, error) {
		items := make([]provider.Item, 0, n)
		for i := 1; i <= n; i++ {
			items = append(items, provider.Item{
				URL:     fmt.Sprintf("https://%s.example.test/result-%d", id, i),
				Title:   fmt.Sprintf("%s result %d", id, i),
				Snippet: fmt.Sprintf("snippet %d from %s", i, id),
			})
		}
		return provider.Response{Items: items}, nil
	}
}

// EN: Fail answers with the error.
// RU: Fail отвечает ошибкой.
func Fail(err error) Handler {
	return func(context.Context, provider.Query) (provider.Response, error) {
		return provider.Response{}, err
	}
}

// EN: Empty answers with no items and no error.
// RU: Empty отвечает без элементов и без ошибки.
func Empty() Handler {
	return func(context.Context, provider.Query) (provider.Response, error) {
		return provider.Response{}, nil
	}
}

// EN: Block waits until the call context ends and returns its error.
// RU: Block ждет завершения контекста вызова и возвращает его ошибку.
func Block() Handler {
	return func(ctx context.Context, _ provider.Query) (provider.Response, error) {
		<-ctx.Done()
		return provider.Response{}, ctx.Err()
	}
}

// EN: Fake is a configurable provider double that records the queries it receives.
// RU: Fake - настраиваемый двойник провайдера, который записывает полученные запросы.
type Fake struct {
	mu      sync.Mutex
	desc    provider.Descriptor
	handler Handler
	queries []provider.Query
	entered chan struct{}
}

// EN: NewFake builds a free, keyless provider with two items per call for the given classes.
// RU: NewFake строит бесплатного провайдера без ключа, отвечающего двумя элементами, для заданных классов.
func NewFake(id string, classes ...provider.Class) *Fake {
	return &Fake{
		desc:    provider.Descriptor{ID: id, Classes: classes, Cost: provider.CostModel{Kind: provider.CostFree}},
		handler: Succeed(id, 2),
		entered: make(chan struct{}, 1),
	}
}

// EN: Do replaces the behaviour of the double and returns it.
// RU: Do заменяет поведение двойника и возвращает его.
func (f *Fake) Do(h Handler) *Fake {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.handler = h
	return f
}

// EN: Describe changes the descriptor of the double and returns it.
// RU: Describe изменяет описание двойника и возвращает его.
func (f *Fake) Describe(change func(*provider.Descriptor)) *Fake {
	f.mu.Lock()
	defer f.mu.Unlock()
	change(&f.desc)
	return f
}

// EN: Descriptor implements provider.Provider.
// RU: Descriptor реализует provider.Provider.
func (f *Fake) Descriptor() provider.Descriptor {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.desc
}

// EN: Search implements provider.Provider.
// RU: Search реализует provider.Provider.
func (f *Fake) Search(ctx context.Context, q provider.Query) (provider.Response, error) {
	f.mu.Lock()
	f.queries = append(f.queries, q)
	handler := f.handler
	f.mu.Unlock()
	select {
	case f.entered <- struct{}{}:
	default:
	}
	return handler(ctx, q)
}

// EN: Queries returns the queries received so far.
// RU: Queries возвращает полученные к этому моменту запросы.
func (f *Fake) Queries() []provider.Query {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]provider.Query(nil), f.queries...)
}

// EN: Calls returns the number of Search calls so far.
// RU: Calls возвращает число вызовов Search к этому моменту.
func (f *Fake) Calls() int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return len(f.queries)
}

// EN: Entered is signalled when a Search call starts.
// RU: Entered получает сигнал, когда начинается вызов Search.
func (f *Fake) Entered() <-chan struct{} { return f.entered }

// EN: IDs returns the ids of the providers in order.
// RU: IDs возвращает id провайдеров по порядку.
func IDs(providers []provider.Provider) []string {
	ids := make([]string, 0, len(providers))
	for _, p := range providers {
		ids = append(ids, p.Descriptor().ID)
	}
	return ids
}
