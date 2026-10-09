// EN: Package config decodes the `research` section of `.clodus/config.yaml`.
// RU: Пакет config декодирует секцию `research` файла `.clodus/config.yaml`.
package config

import (
	"errors"

	"go.uber.org/fx"

	appconfig "github.com/MorozFir/clodus/internal/config"
)

// EN: ErrNotImplemented marks a stub body that the implementation replaces.
// RU: ErrNotImplemented помечает тело-заглушку, которое заменяет реализация.
var ErrNotImplemented = errors.New("not implemented")

// EN: SectionName is the name of the configuration section.
// RU: SectionName - имя секции конфигурации.
const SectionName = "research"

// EN: FetchSettings are the limits of the page fetcher.
// RU: FetchSettings - ограничения загрузчика страниц.
type FetchSettings struct {
	MaxBytes       int `yaml:"max_bytes"`
	TimeoutSeconds int `yaml:"timeout_seconds"`
	MaxRedirects   int `yaml:"max_redirects"`
}

// EN: Settings are the typed contents of the `research` section; Order is keyed by source class name (web, docs, code, paper).
// RU: Settings - типизированное содержимое секции `research`; Order индексируется именем класса источника (web, docs, code, paper).
type Settings struct {
	Providers      []string            `yaml:"providers"`
	Order          map[string][]string `yaml:"order"`
	TimeoutSeconds int                 `yaml:"timeout_seconds"`
	Fetch          FetchSettings       `yaml:"fetch"`
}

// EN: Load decodes the `research` section over the defaults and rejects unknown keys.
// RU: Load декодирует секцию `research` поверх значений по умолчанию и отклоняет неизвестные ключи.
func Load(_ *appconfig.Config) (Settings, error) {
	return Settings{}, ErrNotImplemented
}

// EN: Module is the fx module that provides Settings; the implementation registers Load here.
// RU: Module - fx-модуль, поставляющий Settings; реализация регистрирует здесь Load.
var Module = fx.Module("research-config")
