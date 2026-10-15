package backends

// EN: DefaultExtraction is the page extraction backend of the default configuration.
// RU: DefaultExtraction - бэкенд извлечения страниц в конфигурации по умолчанию.
const DefaultExtraction = ""

// EN: DefaultOrder returns the per-class provider order of the default configuration.
// RU: DefaultOrder возвращает порядок провайдеров по классам в конфигурации по умолчанию.
func DefaultOrder() map[string][]string { return nil }
