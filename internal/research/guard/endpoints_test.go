package guard_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

func TestRegistryEndpoints_ReportsBaseURLOfEnabledProviders(t *testing.T) {
	searx := urlProvider{Fake: testutil.NewFake("searx", provider.ClassWeb), url: "http://127.0.0.1:8080"}
	hosted := urlProvider{Fake: testutil.NewFake("hosted", provider.ClassWeb), url: "https://search.example.test"}
	plain := testutil.NewFake("plain", provider.ClassWeb)
	reg, err := provider.NewStaticRegistry(t.Context(), []provider.Provider{searx, hosted, plain},
		testutil.Settings("searx", "plain"), &testutil.Resolver{})
	require.NoError(t, err)

	endpoints := guard.NewRegistryEndpoints(reg)

	got, ok := endpoints.BaseURL("searx")
	assert.True(t, ok)
	assert.Equal(t, "http://127.0.0.1:8080", got)
	_, plainOK := endpoints.BaseURL("plain")
	assert.False(t, plainOK, "an adapter without the BaseURL method has no endpoint")
	_, hostedOK := endpoints.BaseURL("hosted")
	assert.False(t, hostedOK, "a provider that is not enabled is not asked")
	_, unknownOK := endpoints.BaseURL("unknown")
	assert.False(t, unknownOK)
}

func TestRegistryEndpoints_EmptyBaseURLIsNoEndpoint(t *testing.T) {
	blank := urlProvider{Fake: testutil.NewFake("blank", provider.ClassWeb), url: ""}
	reg, _ := testutil.NewRegistry(t, blank)
	other := urlProvider{Fake: testutil.NewFake("other", provider.ClassWeb), url: "http://10.0.0.1"}
	reg2, _ := testutil.NewRegistry(t, other)

	_, blankOK := guard.NewRegistryEndpoints(reg).BaseURL("blank")
	got, otherOK := guard.NewRegistryEndpoints(reg2).BaseURL("other")

	assert.False(t, blankOK, "an adapter that reports no URL has no endpoint")
	assert.True(t, otherOK)
	assert.Equal(t, "http://10.0.0.1", got)
}
