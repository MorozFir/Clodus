// EN: Package config decodes the `research` section of `.clodus/config.yaml`.
// RU: Пакет config декодирует секцию `research` файла `.clodus/config.yaml`.
package config

import (
	"fmt"
	"regexp"

	"go.uber.org/fx"

	appconfig "github.com/MorozFir/clodus/internal/config"
	"github.com/MorozFir/clodus/internal/research/secretsamples"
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
	// EN: maxCodeFragment is the largest accepted value of research.guard.max_code_fragment.
	// RU: maxCodeFragment - наибольшее допустимое значение research.guard.max_code_fragment.
	maxCodeFragment = 200
)

// EN: DefaultMaxCodeFragment is the default of research.guard.max_code_fragment.
// RU: DefaultMaxCodeFragment - значение по умолчанию research.guard.max_code_fragment.
const DefaultMaxCodeFragment = defaultMaxCodeFragment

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

// EN: DefaultSearXNGURL is the default of research.searxng.base_url: the loopback address published by deploy/compose.yaml.
// RU: DefaultSearXNGURL - значение по умолчанию research.searxng.base_url: loopback-адрес, который публикует deploy/compose.yaml.
const DefaultSearXNGURL = "http://127.0.0.1:18080"

// EN: SearXNGSettings configure the SearXNG provider; TimeoutSeconds 0 means the provider default.
// RU: SearXNGSettings настраивают провайдера SearXNG; TimeoutSeconds 0 означает значение провайдера по умолчанию.
type SearXNGSettings struct {
	BaseURL        string `yaml:"base_url"`
	AllowPublic    bool   `yaml:"allow_public"`
	TimeoutSeconds int    `yaml:"timeout_seconds"`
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
	Guard          GuardSettings       `yaml:"guard"`
	// EN: Limits holds the client-side limits keyed by provider id.
	// RU: Limits содержит клиентские ограничения, индексированные id провайдера.
	Limits map[string]LimitSettings `yaml:"limits"`
	// EN: SearXNG configures the self-hosted SearXNG provider.
	// RU: SearXNG настраивает self-hosted провайдера SearXNG.
	SearXNG SearXNGSettings `yaml:"searxng"`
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
		Guard:   GuardSettings{MaxCodeFragment: defaultMaxCodeFragment},
		SearXNG: SearXNGSettings{BaseURL: DefaultSearXNGURL},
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
	if g.MaxCodeFragment > maxCodeFragment {
		return fmt.Errorf("research.guard.max_code_fragment must be at most %d", maxCodeFragment)
	}
	samples := secretsamples.Values()
	for i, pattern := range g.SecretAllowlist {
		compiled, err := regexp.Compile(pattern)
		if err != nil {
			return fmt.Errorf("research.guard.secret_allowlist[%d] is not a valid regular expression", i)
		}
		if isBroad(compiled, samples) {
			return fmt.Errorf("research.guard.secret_allowlist[%d] is too broad: it matches the empty string or a built-in sample secret", i)
		}
	}
	return nil
}

// EN: isBroad reports whether the pattern matches the empty string or any sample secret, so that it would suppress real
// EN: findings.
// RU: isBroad сообщает, совпадает ли шаблон с пустой строкой или с любым образцом секрета, то есть подавил бы реальные
// RU: срабатывания.
func isBroad(pattern *regexp.Regexp, samples []string) bool {
	if pattern.MatchString("") {
		return true
	}
	for _, sample := range samples {
		if pattern.MatchString(sample) {
			return true
		}
	}
	return false
}

// EN: Module is the fx module that provides Settings from the loaded configuration.
// RU: Module - fx-модуль, поставляющий Settings из загруженной конфигурации.
var Module = fx.Module("research-config", fx.Provide(Load))
