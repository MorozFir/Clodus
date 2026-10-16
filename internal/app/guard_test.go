package app_test

import (
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: ghpFixture is a token-shaped string assembled from pieces.
// RU: ghpFixture - строка в форме токена, собранная из частей.
const ghpFixture = "ghp_" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8"

func TestRun_GuardRejectsSecretQuery(t *testing.T) {
	var fake *testutil.Fake
	capture := provider.AsProvider(func() *testutil.Fake {
		fake = testutil.NewFake("fake", provider.ClassWeb, provider.ClassDocs, provider.ClassCode, provider.ClassPaper)
		return fake
	})

	dir, code, stdout, stderr := runWith(t, map[string]string{".clodus/config.yaml": researchConfig},
		[]string{"research", "web-search", "--json", "why does " + ghpFixture + " fail"}, capture)

	assert.Equal(t, 1, code, "the guarded query fails the command, stderr: %s", stderr)
	assert.Empty(t, stdout)
	assert.Contains(t, stderr, "secret-detected", "the failure names the reason")
	assert.NotContains(t, stderr, ghpFixture, "the secret is not echoed")
	assert.NotContains(t, stderr, "A1b2C3d4E5f6")
	require.NotNil(t, fake, "the test provider was constructed")
	assert.Equal(t, 0, fake.Calls(), "the provider is never called with a secret")
	text := testutil.ReadAuditText(t, filepath.Join(dir, ".clodus"))
	assert.NotContains(t, text, "A1b2C3d4E5f6", "the audit log holds no secret")
	assert.Equal(t, 1, strings.Count(text, "research_web_search"), "the failed call is audited once")
}

func TestRun_GuardLocalOnlyConfigRejectsProvider(t *testing.T) {
	var fake *testutil.Fake
	capture := provider.AsProvider(func() *testutil.Fake {
		fake = testutil.NewFake("fake", provider.ClassWeb, provider.ClassDocs, provider.ClassCode, provider.ClassPaper)
		return fake
	})
	files := map[string]string{".clodus/config.yaml": researchConfig + "security:\n  local_only: true\n"}

	_, code, _, stderr := runWith(t, files, []string{"research", "web-search", "clean question"}, capture)

	assert.Equal(t, 1, code)
	assert.Contains(t, stderr, "local-only")
	require.NotNil(t, fake)
	assert.Equal(t, 0, fake.Calls(), "no external request is made in local-only mode")
}
