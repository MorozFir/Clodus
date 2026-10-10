package router_test

import (
	"context"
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

// EN: For any sequence of provider outcomes, the decorators run exactly once before each provider attempt (the retry after
// EN: a rate limit included) and the observer is called exactly once per attempt, with Called true exactly for the attempts
// EN: whose decorators all accepted.
// RU: Для любой последовательности исходов провайдеров декораторы выполняются ровно один раз перед каждой попыткой
// RU: (включая повтор после ограничения частоты), а наблюдатель вызывается ровно один раз на попытку, причем Called равен
// RU: true ровно для попыток, которые приняли все декораторы.
func TestRoute_PropertyObserverOncePerAttemptAndCalledMatchesDecorators(t *testing.T) {
	rng := rand.New(rand.NewSource(20261012))
	for iteration := range 80 {
		count := 1 + rng.Intn(5)
		outcomes := make([]outcome, count)
		rejected := make([]bool, count)
		fakes := make([]*testutil.Fake, count)
		for i := range count {
			outcomes[i] = outcome(rng.Intn(6))
			rejected[i] = rng.Intn(4) == 0
			id := fmt.Sprintf("p%d", i)
			fakes[i] = testutil.NewFake(id, provider.ClassWeb).Do(handlerFor(id, outcomes[i]))
		}
		var mu sync.Mutex
		decorated := map[string]int{}
		decorator := func(_ context.Context, a router.Attempt) error {
			mu.Lock()
			defer mu.Unlock()
			decorated[a.Provider.ID]++
			for i := range count {
				if rejected[i] && a.Provider.ID == fmt.Sprintf("p%d", i) {
					return reasonError{reason: "generated-rejection"}
				}
			}
			return nil
		}
		log := &observerLog{}
		r, _ := newRouter(t, asProviders(fakes...),
			router.WithTimeout(10*time.Millisecond),
			router.WithDecorators(decorator),
			router.WithObservers(log.observer("o", nil)))

		_, _ = r.Route(testCtx(t), webQuery)

		label := fmt.Sprintf("iteration %d outcomes %v rejected %v", iteration, outcomes, rejected)
		perProvider := map[string]int{}
		for _, c := range log.all() {
			id := c.Attempt.Provider.ID
			perProvider[id]++
			var idx int
			_, err := fmt.Sscanf(id, "p%d", &idx)
			require.NoError(t, err, label)
			assert.Equal(t, !rejected[idx], c.Outcome.Called, "%s: Called for %s", label, id)
			if rejected[idx] {
				assert.Equal(t, "generated-rejection", c.Outcome.Reason, "%s: reason for %s", label, id)
			}
		}
		for id, n := range perProvider {
			assert.Equal(t, decorated[id], n, "%s: observer calls equal decorator runs for %s", label, id)
		}
		assert.Equal(t, len(decorated), len(perProvider), label)
		assert.NotEmpty(t, perProvider, "%s: at least one attempt was observed", label)
	}
}
