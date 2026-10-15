package backends

// EN: DefaultExtraction is the page extraction backend of the default configuration.
// RU: DefaultExtraction - бэкенд извлечения страниц в конфигурации по умолчанию.
const DefaultExtraction = LocalExtractID

// EN: DefaultOrder returns the per-class provider order of the default configuration (decision report, section 4).
// EN: Every call returns a fresh map, so callers may modify it.
// RU: DefaultOrder возвращает порядок провайдеров по классам в конфигурации по умолчанию (отчет о решении, раздел 4).
// RU: Каждый вызов возвращает новую карту, поэтому вызывающая сторона может ее изменять.
func DefaultOrder() map[string][]string {
	return map[string][]string{
		"web":   {"searxng"},
		"docs":  {"deepwiki", "context7", "searxng"},
		"code":  {"deepwiki", "github-search"},
		"paper": {"arxiv", "searxng"},
	}
}
