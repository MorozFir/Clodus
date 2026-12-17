package testutil

import (
	"context"
	"fmt"
	"sync"
	"testing"

	"github.com/stretchr/testify/require"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: Resolver is a credential resolver double: known names give their value, others give secrets.ErrNotFound.
// RU: Resolver - двойник резолвера секретов: известные имена дают значение, остальные дают secrets.ErrNotFound.
type Resolver struct {
	mu     sync.Mutex
	Values map[string]string
	Errs   map[string]error
	calls  []string
}

// EN: Resolve implements provider.CredentialResolver.
// RU: Resolve реализует provider.CredentialResolver.
func (r *Resolver) Resolve(ctx context.Context, name string) (string, error) {
	r.mu.Lock()
	r.calls = append(r.calls, name)
	r.mu.Unlock()
	if err := ctx.Err(); err != nil {
		return "", fmt.Errorf("resolve credential %s: %w", name, err)
	}
	if err, ok := r.Errs[name]; ok {
		return "", err
	}
	if value, ok := r.Values[name]; ok {
		return value, nil
	}
	return "", fmt.Errorf("resolve credential %s: %w", name, secrets.ErrNotFound)
}

// EN: Calls returns the credential names resolved so far.
// RU: Calls возвращает имена секретов, полученные к этому моменту.
func (r *Resolver) Calls() []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]string(nil), r.calls...)
}

// EN: Settings returns research settings that select the given provider ids in order, with a 5 s provider timeout.
// RU: Settings возвращает настройки исследований, выбирающие заданные id провайдеров по порядку, с таймаутом провайдера 5 с.
func Settings(ids ...string) rconfig.Settings {
	return rconfig.Settings{
		Providers:      ids,
		TimeoutSeconds: 5,
		Fetch:          rconfig.FetchSettings{MaxBytes: 2 << 20, TimeoutSeconds: 5, MaxRedirects: 5},
	}
}

// EN: NewRegistry builds a static registry that selects every given provider, in the given order.
// RU: NewRegistry строит статический реестр, выбирающий всех заданных провайдеров в заданном порядке.
func NewRegistry(t testing.TB, providers ...provider.Provider) (*provider.Registry, rconfig.Settings) {
	t.Helper()
	settings := Settings(IDs(providers)...)
	reg, err := provider.NewStaticRegistry(context.Background(), providers, settings, &Resolver{})
	require.NoError(t, err)
	return reg, settings
}
