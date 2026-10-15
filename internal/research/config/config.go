// EN: Package config decodes the `research` section of `.clodus/config.yaml`.
// RU: Пакет config декодирует секцию `research` файла `.clodus/config.yaml`.
package config

import (
	"fmt"

	"go.uber.org/fx"

	appconfig "github.com/MorozFir/clodus/internal/config"
)

// EN: Defaults of the section: provider timeout, fetch size limit, fetch timeout and redirect limit.
// RU: Значения по умолчанию секции: таймаут провайдера, лимит размера страницы, таймаут загрузки и лимит редиректов.
const (
	defaultTimeoutSeconds      = 20
	defaultFetchMaxBytes       = 2 * 1024 * 1024
	defaultFetchTimeoutSeconds = 15
	defaultFetchMaxRedirects   = 5
)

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

// EN: LimitSettings are the client-side limits of one provider; Quota 0 means no daily quota.
// RU: LimitSettings - клиентские ограничения одного провайдера; Quota 0 означает отсутствие дневной квоты.
type LimitSettings struct {
	Rate            int `yaml:"rate"`
	IntervalSeconds int `yaml:"interval_seconds"`
	MaxWaitSeconds  int `yaml:"max_wait_seconds"`
	Quota           int `yaml:"quota"`
}

// EN: Settings are the typed contents of the `research` section; Order is keyed by source class name (web, docs, code, paper).
// RU: Settings - типизированное содержимое секции `research`; Order индексируется именем класса источника (web, docs, code, paper).
type Settings struct {
	Providers      []string            `yaml:"providers"`
	Order          map[string][]string `yaml:"order"`
	TimeoutSeconds int                 `yaml:"timeout_seconds"`
	Fetch          FetchSettings       `yaml:"fetch"`
	// EN: Limits is keyed by provider id; the stub leaves it out of the decoded keys, the implementation sets `yaml:"limits"`.
	// RU: Limits индексируется id провайдера; заглушка не включает его в декодируемые ключи, реализация задает `yaml:"limits"`.
	Limits map[string]LimitSettings `yaml:"-"`
}

// EN: Load decodes the `research` section over the defaults and rejects unknown keys.
// RU: Load декодирует секцию `research` поверх значений по умолчанию и отклоняет неизвестные ключи.
func Load(c *appconfig.Config) (Settings, error) {
	defaults := Settings{
		TimeoutSeconds: defaultTimeoutSeconds,
		Fetch: FetchSettings{
			MaxBytes:       defaultFetchMaxBytes,
			TimeoutSeconds: defaultFetchTimeoutSeconds,
			MaxRedirects:   defaultFetchMaxRedirects,
		},
	}
	settings, err := appconfig.Section(c, SectionName, defaults)
	if err != nil {
		return Settings{}, fmt.Errorf("load research settings: %w", err)
	}
	return settings, nil
}

// EN: Module is the fx module that provides Settings from the loaded configuration.
// RU: Module - fx-модуль, поставляющий Settings из загруженной конфигурации.
var Module = fx.Module("research-config", fx.Provide(Load))
