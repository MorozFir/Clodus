// EN: Package config loads `.clodus/config.yaml` and decodes typed module sections.
// RU: Пакет config загружает `.clodus/config.yaml` и декодирует типизированные секции модулей.
package config

import (
	"errors"

	"go.uber.org/fx"
)

// EN: ErrNotImplemented marks behavior that is not written yet.
// RU: ErrNotImplemented помечает поведение, которое еще не написано.
var ErrNotImplemented = errors.New("not implemented")

// EN: Module is the fx module of the config package.
// RU: Module - fx-модуль пакета config.
var Module = fx.Module("config")

// EN: Config is a loaded configuration file.
// RU: Config - загруженный файл конфигурации.
type Config struct{}

// EN: Credential is a reference name of a secret; the YAML form is `cred:<name>`.
// RU: Credential - имя ссылки на секрет; в YAML записывается как `cred:<name>`.
type Credential string

// EN: Load reads the configuration file at path.
// RU: Load читает файл конфигурации по пути path.
func Load(path string) (*Config, error) {
	_ = path
	return nil, ErrNotImplemented
}

// EN: Section decodes the named section over defaults, rejecting unknown keys.
// RU: Section декодирует именованную секцию поверх значений по умолчанию, отклоняя неизвестные ключи.
func Section[T any](c *Config, name string, defaults T) (T, error) {
	_, _, _ = c, name, defaults
	var zero T
	return zero, ErrNotImplemented
}
