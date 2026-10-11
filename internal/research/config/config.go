// EN: Package config decodes the `research` section of `.clodus/config.yaml`.
// RU: Пакет config декодирует секцию `research` файла `.clodus/config.yaml`.
package config

import (
	"fmt"
	"regexp"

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
	defaultMaxCodeFragment     = 80
	// EN: minCodeFragment is the smallest accepted value of research.guard.max_code_fragment.
	// RU: minCodeFragment - наименьшее допустимое значение research.guard.max_code_fragment.
	minCodeFragment = 20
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

// EN: GuardSettings are the limits of the outbound guard: the shortest verbatim repository fragment that is rejected and
// EN: the regular expressions of tokens that are not treated as secrets.
// RU: GuardSettings - параметры исходящего охранника: наименьший дословный фрагмент репозитория, который отклоняется, и
// RU: регулярные выражения токенов, которые не считаются секретами.
type GuardSettings struct {
	MaxCodeFragment int      `yaml:"max_code_fragment"`
	SecretAllowlist []string `yaml:"secret_allowlist"`
}

// EN: Settings are the typed contents of the `research` section; Order is keyed by source class name (web, docs, code, paper).
// RU: Settings - типизированное содержимое секции `research`; Order индексируется именем класса источника (web, docs, code, paper).
type Settings struct {
	Providers      []string            `yaml:"providers"`
	Order          map[string][]string `yaml:"order"`
	TimeoutSeconds int                 `yaml:"timeout_seconds"`
	Fetch          FetchSettings       `yaml:"fetch"`
	Guard          GuardSettings       `yaml:"guard"`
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
		Guard: GuardSettings{MaxCodeFragment: defaultMaxCodeFragment},
	}
	settings, err := appconfig.Section(c, SectionName, defaults)
	if err != nil {
		return Settings{}, fmt.Errorf("load research settings: %w", err)
	}
	if err := validateGuard(settings.Guard); err != nil {
		return Settings{}, err
	}
	return settings, nil
}

// EN: validateGuard checks the guard limits; an invalid allow-list entry is reported by index, never by value.
// RU: validateGuard проверяет параметры охранника; неверный элемент списка разрешенных сообщается по индексу, а не по значению.
func validateGuard(g GuardSettings) error {
	if g.MaxCodeFragment < minCodeFragment {
		return fmt.Errorf("research.guard.max_code_fragment must be at least %d", minCodeFragment)
	}
	for i, pattern := range g.SecretAllowlist {
		if _, err := regexp.Compile(pattern); err != nil {
			return fmt.Errorf("research.guard.secret_allowlist[%d] is not a valid regular expression", i)
		}
	}
	return nil
}

// EN: Module is the fx module that provides Settings from the loaded configuration.
// RU: Module - fx-модуль, поставляющий Settings из загруженной конфигурации.
var Module = fx.Module("research-config", fx.Provide(Load))
