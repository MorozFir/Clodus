package setup

import (
	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: ConfigChange is the research section content that setup owns: the enabled providers, the order per class, the limits
// EN: and the SearXNG settings (nil when SearXNG is not selected).
// RU: ConfigChange - содержимое секции research, которым владеет setup: включенные провайдеры, порядок по классам,
// RU: ограничения и настройки SearXNG (nil, если SearXNG не выбран).
type ConfigChange struct {
	Providers []string
	SearXNG   *rconfig.SearXNGSettings
	Limits    map[string]rconfig.LimitSettings
	Order     map[string][]string
}

// EN: Selection is what the configuration file currently enables.
// RU: Selection - то, что файл конфигурации включает сейчас.
type Selection struct {
	Providers []string
	SearXNG   rconfig.SearXNGSettings
}

// EN: NewConfigChange builds the change for the selected catalog providers and the optional SearXNG settings: providers in
// EN: catalog order plus searxng, the default order per class filtered to them (all four classes present), the default limits.
// RU: NewConfigChange строит изменение для выбранных провайдеров каталога и необязательных настроек SearXNG: провайдеры в
// RU: порядке каталога плюс searxng, порядок по умолчанию для классов, отфильтрованный по ним (все четыре класса), и
// RU: ограничения по умолчанию.
func NewConfigChange(providers []string, searxng *rconfig.SearXNGSettings) ConfigChange {
	return ConfigChange{}
}

// EN: ApplyConfig merges the change into the configuration file at path, preserving every other key and comment; the file is
// EN: replaced through a temporary file and a rename and is not touched when the content is identical.
// RU: ApplyConfig вносит изменение в файл конфигурации по пути path, сохраняя остальные ключи и комментарии; файл заменяется
// RU: через временный файл и переименование и не затрагивается, если содержимое совпадает.
func ApplyConfig(path string, c ConfigChange) (changed bool, err error) {
	return false, ErrNotImplemented
}

// EN: ReadSelection reads the enabled providers and the SearXNG settings from the configuration file; a missing file gives
// EN: an empty selection.
// RU: ReadSelection читает включенные провайдеры и настройки SearXNG из файла конфигурации; отсутствующий файл дает пустой выбор.
func ReadSelection(path string) (Selection, error) { return Selection{}, ErrNotImplemented }
