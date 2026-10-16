package guard

import (
	"fmt"

	appconfig "github.com/MorozFir/clodus/internal/config"
)

// EN: SectionName is the name of the configuration section of the provider policy.
// RU: SectionName - имя секции конфигурации политики провайдеров.
const SectionName = "security"

// EN: Settings are the typed contents of the `security` section; LocalProviders is nil when the key is absent.
// RU: Settings - типизированное содержимое секции `security`; LocalProviders равен nil, когда ключ отсутствует.
type Settings struct {
	LocalOnly         bool     `yaml:"local_only"`
	ProviderAllowlist []string `yaml:"provider_allowlist"`
	LocalProviders    []string `yaml:"local_providers"`
}

// EN: LoadSettings decodes the `security` section over the defaults and rejects unknown keys.
// RU: LoadSettings декодирует секцию `security` поверх значений по умолчанию и отклоняет неизвестные ключи.
func LoadSettings(c *appconfig.Config) (Settings, error) {
	settings, err := appconfig.Section(c, SectionName, Settings{})
	if err != nil {
		return Settings{}, fmt.Errorf("load security settings: %w", err)
	}
	return settings, nil
}
