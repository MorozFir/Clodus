package config_test

import (
	"bytes"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gopkg.in/yaml.v3"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: decodeDefaults decodes the embedded defaults strictly: unknown keys are rejected.
// RU: decodeDefaults строго декодирует встроенные значения по умолчанию: неизвестные ключи отклоняются.
func decodeDefaults(t *testing.T) rconfig.Settings {
	t.Helper()
	dec := yaml.NewDecoder(bytes.NewReader(rconfig.DefaultsYAML))
	dec.KnownFields(true)
	var s rconfig.Settings
	require.NoError(t, dec.Decode(&s))
	return s
}

// EN: The embedded defaults decode into Settings without unknown keys and carry a provider list and an order.
// RU: Встроенные значения по умолчанию декодируются в Settings без неизвестных ключей и содержат список провайдеров и порядок.
func TestDefaults_DecodesIntoSettings(t *testing.T) {
	s := decodeDefaults(t)

	assert.NotEmpty(t, s.Providers)
	assert.Len(t, s.Order, 4)
}

// EN: The per-class order equals the order table of the decision report.
// RU: Порядок по классам равен таблице порядка из отчета о решении.
func TestDefaults_OrderEqualsDecisionReport(t *testing.T) {
	s := decodeDefaults(t)

	assert.Equal(t, map[string][]string{
		"web":   {"searxng"},
		"docs":  {"deepwiki", "context7", "searxng"},
		"code":  {"deepwiki", "github-search"},
		"paper": {"arxiv", "searxng"},
	}, s.Order)
}

// EN: The provider list holds the four adapters of this bolt and the self-hosted search.
// RU: Список провайдеров содержит четыре адаптера этого болта и самохостируемый поиск.
func TestDefaults_ProvidersListed(t *testing.T) {
	s := decodeDefaults(t)

	assert.Equal(t, []string{"arxiv", "deepwiki", "context7", "github-search", "searxng"}, s.Providers)
}
