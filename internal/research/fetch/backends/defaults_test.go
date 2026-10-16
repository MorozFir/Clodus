package backends_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: decisionReportOrder is the per-class order of section 4 of the decision report (papers is the class paper).
// RU: decisionReportOrder - порядок по классам из раздела 4 отчета о решении (papers - класс paper).
func decisionReportOrder() map[string][]string {
	return map[string][]string{
		"web":   {"searxng"},
		"docs":  {"deepwiki", "context7", "searxng"},
		"code":  {"deepwiki", "github-search"},
		"paper": {"arxiv", "searxng"},
	}
}

// EN: The default order equals the decision report exactly.
// RU: Порядок по умолчанию в точности равен отчету о решении.
func TestDefaultOrder_EqualsDecisionReport(t *testing.T) {
	assert.Equal(t, decisionReportOrder(), backends.DefaultOrder())
}

// EN: Mutating the returned map and its slices does not change the next result.
// RU: Изменение возвращенной карты и ее срезов не меняет следующий результат.
func TestDefaultOrder_ReturnsCopy(t *testing.T) {
	first := backends.DefaultOrder()
	require.NotNil(t, first)
	for key := range first {
		if len(first[key]) > 0 {
			first[key][0] = "mutated"
		}
		first[key] = append(first[key], "extra")
	}
	first["injected"] = []string{"x"}
	delete(first, "web")

	assert.Equal(t, decisionReportOrder(), backends.DefaultOrder())
}

// EN: Every key of the default order is a valid class and all four classes are present.
// RU: Каждый ключ порядка по умолчанию - допустимый класс, и присутствуют все четыре класса.
func TestDefaultOrder_ClassKeysAreValidClasses(t *testing.T) {
	order := backends.DefaultOrder()

	for key := range order {
		assert.True(t, provider.Class(key).Valid(), "key %q", key)
	}
	for _, class := range []provider.Class{provider.ClassWeb, provider.ClassDocs, provider.ClassCode, provider.ClassPaper} {
		assert.Contains(t, order, string(class))
	}
}

// EN: Page extraction of the default configuration is the local backend.
// RU: Извлечение страниц в конфигурации по умолчанию - локальный бэкенд.
func TestDefaultExtraction_IsLocal(t *testing.T) {
	assert.Equal(t, "local-extract", backends.LocalExtractID)
	assert.Equal(t, backends.LocalExtractID, backends.DefaultExtraction)
}
