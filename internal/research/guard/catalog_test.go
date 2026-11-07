package guard_test

import (
	"encoding/json"
	"os"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
)

type catalogFixture struct {
	Text string `json:"text"`
	Rule string `json:"rule"`
}

func readCatalogFixtures(t *testing.T) []catalogFixture {
	t.Helper()
	data, err := os.ReadFile("testdata/shared-secret-fixtures.json")
	require.NoError(t, err)
	var fixtures []catalogFixture
	require.NoError(t, json.Unmarshal(data, &fixtures))
	require.NotEmpty(t, fixtures)
	return fixtures
}

func TestSharedCatalog_SharedFixtures(t *testing.T) {
	data, err := os.ReadFile("secret-rules.json")
	require.NoError(t, err)
	rules, err := guard.LoadRules(data)
	require.NoError(t, err)
	loaded := guard.NewDetector(rules, nil)
	defaults := guard.NewDetector(guard.DefaultRules(), nil)
	for index, fixture := range readCatalogFixtures(t) {
		got, found := loaded.Scan(fixture.Text)
		require.Equal(t, fixture.Rule, got, "catalog fixture %d", index)
		require.Equal(t, fixture.Rule != "", found, "catalog fixture %d", index)
		gotDefault, foundDefault := defaults.Scan(fixture.Text)
		require.Equal(t, fixture.Rule, gotDefault, "default fixture %d", index)
		require.Equal(t, found, foundDefault, "default fixture %d", index)
	}
}

func TestSharedCatalog_AddedRule(t *testing.T) {
	data, err := os.ReadFile("secret-rules.json")
	require.NoError(t, err)
	var catalog struct {
		Schema string           `json:"schema"`
		Rules  []map[string]any `json:"rules"`
	}
	require.NoError(t, json.Unmarshal(data, &catalog))
	catalog.Rules = append(catalog.Rules, map[string]any{
		"id": "catalog-extension", "pattern": `\bfixture-marker-[0-9]{4}\b`,
	})
	updated, err := json.Marshal(catalog)
	require.NoError(t, err)
	rules, err := guard.LoadRules(updated)
	require.NoError(t, err)
	got, found := guard.NewDetector(rules, nil).Scan("fixture-marker-9241")
	require.True(t, found)
	require.Equal(t, "catalog-extension", got)
	original, err := guard.LoadRules(data)
	require.NoError(t, err)
	_, found = guard.NewDetector(original, nil).Scan("fixture-marker-9241")
	require.False(t, found)
}

func TestSharedCatalog_ExternalInput(t *testing.T) {
	catalogPath := os.Getenv("CLODUS_SECRET_TEST_CATALOG")
	if catalogPath == "" {
		catalogPath = "secret-rules.json"
	}
	data, err := os.ReadFile(catalogPath)
	require.NoError(t, err)
	rules, err := guard.LoadRules(data)
	require.NoError(t, err)
	fixtures := readCatalogFixtures(t)
	if input := os.Getenv("CLODUS_SECRET_TEST_INPUT"); input != "" {
		data, err := os.ReadFile(input)
		require.NoError(t, err)
		require.NoError(t, json.Unmarshal(data, &fixtures))
	}
	detector := guard.NewDetector(rules, nil)
	ids := make([]string, len(fixtures))
	for index, fixture := range fixtures {
		ids[index], _ = detector.Scan(fixture.Text)
		require.Equal(t, fixture.Rule, ids[index], "fixture %d", index)
	}
	encoded, err := json.Marshal(ids)
	require.NoError(t, err)
	t.Log("CATALOG_RESULT=" + string(encoded))
}
