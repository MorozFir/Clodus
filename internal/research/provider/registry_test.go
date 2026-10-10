package provider_test

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/secrets"
)

func keyed(f *testutil.Fake, credential string, perCall float64) *testutil.Fake {
	return f.Describe(func(d *provider.Descriptor) {
		d.RequiresCredential = true
		d.Credential = credential
		d.Cost = provider.CostModel{Kind: provider.CostPerCall, PerCallUSD: perCall}
	})
}

func build(t *testing.T, providers []provider.Provider, settings rconfig.Settings, resolver provider.CredentialResolver) *provider.Registry {
	t.Helper()
	reg, err := provider.NewStaticRegistry(context.Background(), providers, settings, resolver)
	require.NoError(t, err)
	return reg
}

func entriesByID(reg *provider.Registry) map[string]provider.Entry {
	out := map[string]provider.Entry{}
	for _, e := range reg.List() {
		out[e.Descriptor.ID] = e
	}
	return out
}

func TestRegistry_ListsRegisteredProviderWithDescriptor(t *testing.T) {
	beta := keyed(testutil.NewFake("beta", provider.ClassCode), "beta-key", 0.003)
	alpha := testutil.NewFake("alpha", provider.ClassWeb, provider.ClassDocs)
	resolver := &testutil.Resolver{Values: map[string]string{"beta-key": "value"}}

	reg := build(t, []provider.Provider{beta, alpha}, testutil.Settings("alpha", "beta"), resolver)

	entries := reg.List()
	require.Len(t, entries, 2)
	assert.Equal(t, "alpha", entries[0].Descriptor.ID, "entries are sorted by id")
	assert.Equal(t, "beta", entries[1].Descriptor.ID)
	assert.Equal(t, alpha.Descriptor(), entries[0].Descriptor)
	assert.Equal(t, []provider.Class{provider.ClassWeb, provider.ClassDocs}, entries[0].Descriptor.Classes)
	assert.False(t, entries[0].Descriptor.RequiresCredential)
	assert.Equal(t, provider.CostFree, entries[0].Descriptor.Cost.Kind)
	assert.True(t, entries[1].Descriptor.RequiresCredential)
	assert.Equal(t, provider.CostModel{Kind: provider.CostPerCall, PerCallUSD: 0.003}, entries[1].Descriptor.Cost)
	for _, e := range entries {
		assert.True(t, e.Enabled, e.Descriptor.ID)
		assert.Empty(t, e.Reason, e.Descriptor.ID)
	}
}

func TestRegistry_ListViaFxModule(t *testing.T) {
	var reg *provider.Registry
	app := fx.New(
		fx.NopLogger,
		provider.Module,
		fx.Supply(testutil.Settings("alpha", "beta")),
		fx.Provide(func() provider.CredentialResolver { return &testutil.Resolver{} }),
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("beta", provider.ClassCode) }),
		provider.AsProvider(func() *testutil.Fake { return testutil.NewFake("alpha", provider.ClassWeb) }),
		fx.Populate(&reg),
	)
	require.NoError(t, app.Err())

	entries := reg.List()

	require.Len(t, entries, 2)
	assert.Equal(t, "alpha", entries[0].Descriptor.ID)
	assert.Equal(t, []provider.Class{provider.ClassWeb}, entries[0].Descriptor.Classes)
	assert.Equal(t, "beta", entries[1].Descriptor.ID)
	assert.True(t, entries[0].Enabled)
	assert.True(t, entries[1].Enabled)
	assert.Equal(t, "clodus.research.providers", provider.ProvidersGroup)
}

func TestRegistry_NewRegistryBuildsFromParams(t *testing.T) {
	reg, err := provider.NewRegistry(provider.RegistryParams{
		Providers: []provider.Provider{testutil.NewFake("alpha", provider.ClassWeb)},
		Settings:  testutil.Settings("alpha"),
		Resolver:  &testutil.Resolver{},
	})

	require.NoError(t, err)
	require.Len(t, reg.List(), 1)
	assert.True(t, reg.List()[0].Enabled)
}

func TestRegistry_DisablesKeyedProviderWithoutCredential(t *testing.T) {
	paid := keyed(testutil.NewFake("paid", provider.ClassWeb), "paid-key", 0.01)
	free := testutil.NewFake("free", provider.ClassWeb)
	resolver := &testutil.Resolver{} // EN: knows no credential. RU: не знает ни одного секрета.

	reg := build(t, []provider.Provider{paid, free}, testutil.Settings("paid", "free"), resolver)

	entries := entriesByID(reg)
	require.Contains(t, entries, "paid")
	assert.False(t, entries["paid"].Enabled)
	assert.Equal(t, "no-credential", entries["paid"].Reason)
	assert.Equal(t, provider.ReasonNoCredential, entries["paid"].Reason)
	assert.True(t, entries["free"].Enabled)
	assert.Equal(t, []string{"free"}, testutil.IDs(reg.Enabled(provider.ClassWeb)))
}

func TestRegistry_KeyedProviderWithCredentialEnabled(t *testing.T) {
	paid := keyed(testutil.NewFake("paid", provider.ClassWeb), "paid-key", 0.01)
	resolver := &testutil.Resolver{Values: map[string]string{"paid-key": "secret-value"}}

	reg := build(t, []provider.Provider{paid}, testutil.Settings("paid"), resolver)

	entries := entriesByID(reg)
	assert.True(t, entries["paid"].Enabled)
	assert.Empty(t, entries["paid"].Reason)
	assert.Equal(t, []string{"paid-key"}, resolver.Calls(), "the credential is looked up by its reference name")
	assert.Equal(t, []string{"paid"}, testutil.IDs(reg.Enabled(provider.ClassWeb)))
}

func TestRegistry_KeylessProviderDoesNotTouchResolver(t *testing.T) {
	resolver := &testutil.Resolver{}

	reg := build(t, []provider.Provider{testutil.NewFake("free", provider.ClassWeb)}, testutil.Settings("free"), resolver)

	assert.True(t, entriesByID(reg)["free"].Enabled)
	assert.Empty(t, resolver.Calls())
}

// EN: A resolver error other than ErrNotFound disables the provider with credential-error; startup continues.
// RU: Ошибка резолвера, отличная от ErrNotFound, отключает провайдера с credential-error; запуск продолжается.
func TestRegistry_ResolverErrorOtherThanNotFoundDisablesProvider(t *testing.T) {
	boom := errors.New("keychain exploded")
	paid := keyed(testutil.NewFake("paid", provider.ClassWeb), "paid-key", 0.01)
	cancelled, cancel := context.WithCancel(context.Background())
	cancel()
	tests := []struct {
		name     string
		ctx      context.Context
		resolver provider.CredentialResolver
	}{
		{
			name:     "resolver failure",
			ctx:      context.Background(),
			resolver: &testutil.Resolver{Errs: map[string]error{"paid-key": fmt.Errorf("read keychain entry paid-key: %w", boom)}},
		},
		{
			name:     "cancelled context",
			ctx:      cancelled,
			resolver: &testutil.Resolver{Values: map[string]string{"paid-key": "v"}},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			reg, err := provider.NewStaticRegistry(tt.ctx, []provider.Provider{paid}, testutil.Settings("paid"), tt.resolver)

			require.NoError(t, err)
			require.NotNil(t, reg)
			entry := entriesByID(reg)["paid"]
			assert.False(t, entry.Enabled)
			assert.Equal(t, provider.ReasonCredentialError, entry.Reason)
		})
	}
}

func TestRegistry_NotFoundWrappedDeepStillMeansNoCredential(t *testing.T) {
	paid := keyed(testutil.NewFake("paid", provider.ClassWeb), "paid-key", 0.01)
	resolver := &testutil.Resolver{Errs: map[string]error{"paid-key": fmt.Errorf("outer: %w", fmt.Errorf("inner: %w", secrets.ErrNotFound))}}

	reg := build(t, []provider.Provider{paid}, testutil.Settings("paid"), resolver)

	assert.Equal(t, provider.ReasonNoCredential, entriesByID(reg)["paid"].Reason)
}

func TestRegistry_DisablesProviderNotInConfig(t *testing.T) {
	alpha := testutil.NewFake("alpha", provider.ClassWeb)
	beta := testutil.NewFake("beta", provider.ClassWeb)
	paid := keyed(testutil.NewFake("paid", provider.ClassWeb), "paid-key", 0.01)
	resolver := &testutil.Resolver{}

	reg := build(t, []provider.Provider{alpha, beta, paid}, testutil.Settings("alpha"), resolver)

	entries := entriesByID(reg)
	assert.True(t, entries["alpha"].Enabled)
	assert.False(t, entries["beta"].Enabled)
	assert.Equal(t, "not-selected", entries["beta"].Reason)
	assert.Equal(t, provider.ReasonNotSelected, entries["beta"].Reason)
	assert.Equal(t, "not-selected", entries["paid"].Reason, "selection is decided before the credential")
	assert.Empty(t, resolver.Calls(), "the credential of an unselected provider is not looked up")
	assert.Equal(t, []string{"alpha"}, testutil.IDs(reg.Enabled(provider.ClassWeb)))
}

func TestRegistry_EnabledOrderFollowsConfigOrder(t *testing.T) {
	newProviders := func() []provider.Provider {
		return []provider.Provider{
			testutil.NewFake("a", provider.ClassWeb, provider.ClassDocs),
			testutil.NewFake("b", provider.ClassWeb),
			testutil.NewFake("c", provider.ClassWeb, provider.ClassDocs),
			testutil.NewFake("d", provider.ClassCode),
		}
	}
	tests := []struct {
		name     string
		settings rconfig.Settings
		class    provider.Class
		want     []string
	}{
		{
			name:     "without order the order of providers is used",
			settings: testutil.Settings("c", "a", "b"),
			class:    provider.ClassWeb,
			want:     []string{"c", "a", "b"},
		},
		{
			name:     "providers that do not support the class are skipped",
			settings: testutil.Settings("c", "a", "b", "d"),
			class:    provider.ClassDocs,
			want:     []string{"c", "a"},
		},
		{
			name: "order of the class replaces the order of providers",
			settings: func() rconfig.Settings {
				s := testutil.Settings("a", "b", "c")
				s.Order = map[string][]string{"web": {"b", "a"}}
				return s
			}(),
			class: provider.ClassWeb,
			want:  []string{"b", "a"},
		},
		{
			name: "order of another class does not apply",
			settings: func() rconfig.Settings {
				s := testutil.Settings("a", "b", "c")
				s.Order = map[string][]string{"docs": {"c"}}
				return s
			}(),
			class: provider.ClassWeb,
			want:  []string{"a", "b", "c"},
		},
		{
			name: "order skips unselected and unsupporting providers",
			settings: func() rconfig.Settings {
				s := testutil.Settings("a", "b", "d")
				s.Order = map[string][]string{"docs": {"c", "b", "d", "a"}}
				return s
			}(),
			class: provider.ClassDocs,
			want:  []string{"a"},
		},
		{
			name:     "class without providers gives an empty list",
			settings: testutil.Settings("a", "b", "c"),
			class:    provider.ClassPaper,
			want:     []string{},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			reg := build(t, newProviders(), tt.settings, &testutil.Resolver{})

			got := testutil.IDs(reg.Enabled(tt.class))

			assert.Equal(t, tt.want, got)
		})
	}
}

func TestRegistry_DuplicateIDFails(t *testing.T) {
	first := testutil.NewFake("dup", provider.ClassWeb)
	second := testutil.NewFake("dup", provider.ClassDocs)

	reg, err := provider.NewStaticRegistry(context.Background(), []provider.Provider{first, second}, testutil.Settings("dup"), &testutil.Resolver{})

	require.ErrorIs(t, err, provider.ErrDuplicateID)
	assert.Contains(t, err.Error(), "dup")
	assert.Nil(t, reg)
}

func TestRegistry_ConfiguredButUnregisteredProviderIsIgnored(t *testing.T) {
	reg := build(t, []provider.Provider{testutil.NewFake("alpha", provider.ClassWeb)}, testutil.Settings("ghost", "alpha"), &testutil.Resolver{})

	entries := reg.List()

	require.Len(t, entries, 1)
	assert.Equal(t, "alpha", entries[0].Descriptor.ID)
	assert.Equal(t, []string{"alpha"}, testutil.IDs(reg.Enabled(provider.ClassWeb)))
}
