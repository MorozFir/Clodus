package research_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"github.com/zalando/go-keyring"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: finding f-afef7866bb2b - research.Module registers the four free adapters; Context7 is disabled without a key.
// RU: finding f-afef7866bb2b - research.Module регистрирует четыре бесплатных адаптера; Context7 отключен без ключа (причина зависит от хранилища секретов хоста).
func TestModule_RegistersFreeProviders(t *testing.T) {
	// EN: The key of the developer in the host keychain or environment must not enable Context7 here.
	// RU: Ключ разработчика в хранилище хоста или окружении не должен включать здесь Context7.
	keyring.MockInit()
	t.Setenv("CLODUS_CONTEXT7_API_KEY", "")
	inTempDir(t, "research:\n  providers: [arxiv, deepwiki, context7, github-search]\n")
	var registry *provider.Registry

	start(t, fx.New(graph(fx.Populate(&registry))...))

	entries := map[string]provider.Entry{}
	for _, e := range registry.List() {
		entries[e.Descriptor.ID] = e
	}
	for _, id := range []string{"arxiv", "deepwiki", "context7", "github-search"} {
		assert.Contains(t, entries, id, "free adapter %s is registered", id)
	}
	require.Contains(t, entries, "context7")
	assert.False(t, entries["context7"].Enabled)
	for _, id := range []string{"arxiv", "deepwiki", "github-search"} {
		assert.True(t, entries[id].Enabled, "keyless adapter %s is enabled: %q", id, entries[id].Reason)
	}
}
