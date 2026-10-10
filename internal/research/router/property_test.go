package router_test

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

type outcome int

const (
	outcomeOK outcome = iota
	outcomeError
	outcomeTimeout
	outcomeRateLimited
	outcomeQuota
	outcomeEmpty
)

var outcomeReasons = map[outcome]string{
	outcomeError:       router.ReasonError,
	outcomeTimeout:     router.ReasonTimeout,
	outcomeRateLimited: router.ReasonRateLimited,
	outcomeQuota:       router.ReasonQuotaExhausted,
	outcomeEmpty:       router.ReasonEmpty,
}

func handlerFor(id string, o outcome) testutil.Handler {
	switch o {
	case outcomeOK:
		return testutil.Succeed(id, 2)
	case outcomeError:
		return testutil.Fail(errors.New("generated failure"))
	case outcomeTimeout:
		return testutil.Block()
	case outcomeRateLimited:
		return testutil.Fail(&provider.RateLimitError{RetryAfter: time.Second})
	case outcomeQuota:
		return testutil.Fail(provider.ErrQuotaExhausted)
	default:
		return testutil.Empty()
	}
}

// EN: For any ordered list of providers with arbitrary outcomes, the first provider with a non-empty success serves,
// EN: the failures are exactly the providers before it, and when none succeeds every provider is listed once.
// RU: Для любого упорядоченного списка провайдеров с произвольными исходами обслуживает первый успешный с непустым результатом,
// RU: сбои - ровно провайдеры до него, а когда успешного нет, каждый провайдер указан один раз.
func TestRoute_PropertyFirstSuccessServesAndFailuresPrecedeIt(t *testing.T) {
	rng := rand.New(rand.NewSource(20261010))
	for iteration := range 60 {
		count := 1 + rng.Intn(6)
		outcomes := make([]outcome, count)
		fakes := make([]*testutil.Fake, count)
		for i := range count {
			outcomes[i] = outcome(rng.Intn(6))
			id := fmt.Sprintf("p%d", i)
			fakes[i] = testutil.NewFake(id, provider.ClassWeb).Do(handlerFor(id, outcomes[i]))
		}
		firstOK := -1
		for i, o := range outcomes {
			if o == outcomeOK {
				firstOK = i
				break
			}
		}
		r, _ := newRouter(t, asProviders(fakes...), router.WithTimeout(10*time.Millisecond))

		res, err := r.Route(testCtx(t), webQuery)

		label := fmt.Sprintf("iteration %d outcomes %v", iteration, outcomes)
		failedCount := count
		if firstOK >= 0 {
			failedCount = firstOK
		}
		want := make([]router.Failure, 0, failedCount)
		for i := range failedCount {
			want = append(want, router.Failure{Provider: fakes[i].Descriptor().ID, Reason: outcomeReasons[outcomes[i]]})
		}
		if firstOK >= 0 {
			require.NoError(t, err, label)
			assert.Equal(t, fakes[firstOK].Descriptor().ID, res.ServedBy, label)
			assert.Equal(t, want, append([]router.Failure{}, res.Failures...), label)
			for i := firstOK + 1; i < count; i++ {
				assert.Equal(t, 0, fakes[i].Calls(), "%s: provider after the serving one is not called", label)
			}
			continue
		}
		var all *router.AllFailedError
		require.ErrorAs(t, err, &all, label)
		assert.Equal(t, want, all.Failures, label)
	}
}

// EN: For any number of decorators, every decorator runs exactly once per provider attempt, in registration order, before Search.
// RU: Для любого числа декораторов каждый декоратор выполняется ровно один раз на попытку обращения к провайдеру, в порядке регистрации, до Search.
func TestRoute_PropertyDecoratorsRunOncePerAttemptInOrder(t *testing.T) {
	rng := rand.New(rand.NewSource(20261011))
	for iteration := range 60 {
		decoratorCount := rng.Intn(6)
		providerCount := 1 + rng.Intn(4)
		var mu sync.Mutex
		var events []string
		record := func(s string) {
			mu.Lock()
			defer mu.Unlock()
			events = append(events, s)
		}
		decorators := make([]router.Decorator, decoratorCount)
		for i := range decoratorCount {
			decorators[i] = func(_ context.Context, a router.Attempt) error {
				record(fmt.Sprintf("d%d:%s", i, a.Provider.ID))
				return nil
			}
		}
		okAt := rng.Intn(providerCount + 1) // EN: providerCount means nobody succeeds. RU: providerCount означает, что успешного нет.
		fakes := make([]*testutil.Fake, providerCount)
		for i := range providerCount {
			id := fmt.Sprintf("p%d", i)
			base := handlerFor(id, outcomeError)
			if i == okAt {
				base = handlerFor(id, outcomeOK)
			}
			fakes[i] = testutil.NewFake(id, provider.ClassWeb).Do(func(ctx context.Context, q provider.Query) (provider.Response, error) {
				record("search:" + id)
				return base(ctx, q)
			})
		}
		var want []string
		for i := range providerCount {
			id := fmt.Sprintf("p%d", i)
			for d := range decoratorCount {
				want = append(want, fmt.Sprintf("d%d:%s", d, id))
			}
			want = append(want, "search:"+id)
			if i == okAt {
				break
			}
		}
		r, _ := newRouter(t, asProviders(fakes...), router.WithDecorators(decorators...))

		_, _ = r.Route(testCtx(t), webQuery)

		assert.Equal(t, want, events, "iteration %d: %d decorators, %d providers, success at %d", iteration, decoratorCount, providerCount, okAt)
	}
}
