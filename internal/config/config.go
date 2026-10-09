// EN: Package config loads `.clodus/config.yaml` and decodes typed module sections.
// RU: Пакет config загружает `.clodus/config.yaml` и декодирует типизированные секции модулей.
package config

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"reflect"
	"strings"

	"go.uber.org/fx"
	"gopkg.in/yaml.v3"
)

// EN: Sentinel errors of the package.
// RU: Сентинельные ошибки пакета.
var (
	ErrUnknownKey        = errors.New("unknown configuration key")
	ErrLiteralCredential = errors.New("literal value in a credential field, use a cred:<name> reference")
	ErrInvalidSection    = errors.New("invalid configuration section")
)

const (
	// EN: DirName is the name of the directory that holds the local clodus files.
	// RU: DirName - имя каталога с локальными файлами clodus.
	DirName = ".clodus"
	// EN: FileName is the name of the configuration file inside DirName.
	// RU: FileName - имя файла конфигурации внутри DirName.
	FileName = "config.yaml"
	// EN: credentialPrefix starts every credential reference.
	// RU: credentialPrefix начинает каждую ссылку на секрет.
	credentialPrefix = "cred:"
)

// EN: Dir is the directory of the local clodus files (configuration, audit log, state database).
// RU: Dir - каталог локальных файлов clodus (конфигурация, журнал аудита, база состояния).
type Dir string

// EN: Module is the fx module of the config package; it provides Dir and the loaded Config.
// RU: Module - fx-модуль пакета config; он поставляет Dir и загруженный Config.
var Module = fx.Module("config",
	fx.Provide(
		func() Dir { return Dir(DirName) },
		func(dir Dir) (*Config, error) { return Load(filepath.Join(string(dir), FileName)) },
	),
)

// EN: Config is a loaded configuration file.
// RU: Config - загруженный файл конфигурации.
type Config struct {
	sections map[string]yaml.Node
}

// EN: Credential is a reference name of a secret; the YAML form is `cred:<name>`.
// RU: Credential - имя ссылки на секрет; в YAML записывается как `cred:<name>`.
type Credential string

// EN: UnmarshalYAML decodes a `cred:<name>` reference and rejects any other value without echoing it.
// RU: UnmarshalYAML декодирует ссылку `cred:<name>` и отклоняет любое другое значение, не повторяя его.
func (c *Credential) UnmarshalYAML(node *yaml.Node) error {
	name, ok := referenceName(node)
	if !ok {
		return fmt.Errorf("line %d: %w", node.Line, ErrLiteralCredential)
	}
	*c = Credential(name)
	return nil
}

// EN: referenceName extracts the name of a `cred:<name>` scalar.
// RU: referenceName извлекает имя из скаляра `cred:<name>`.
func referenceName(node *yaml.Node) (string, bool) {
	if node.Kind != yaml.ScalarNode {
		return "", false
	}
	name, ok := strings.CutPrefix(node.Value, credentialPrefix)
	return name, ok && name != ""
}

// EN: Load reads the configuration file at path; a missing file gives an empty Config.
// RU: Load читает файл конфигурации по пути path; отсутствующий файл дает пустой Config.
func Load(path string) (*Config, error) {
	data, err := os.ReadFile(path) //nolint:gosec // G304: the path is the configuration file chosen by the caller.
	if errors.Is(err, fs.ErrNotExist) {
		return &Config{}, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read config %s: %w", path, err)
	}
	var sections map[string]yaml.Node
	if err := yaml.Unmarshal(data, &sections); err != nil && !errors.Is(err, io.EOF) {
		return nil, fmt.Errorf("parse config %s: %w", path, err)
	}
	return &Config{sections: sections}, nil
}

// EN: Section decodes the named section over defaults, rejecting unknown keys and literal credentials.
// RU: Section декодирует именованную секцию поверх значений по умолчанию, отклоняя неизвестные ключи и литералы секретов.
func Section[T any](c *Config, name string, defaults T) (T, error) {
	var zero T
	if c == nil {
		return defaults, nil
	}
	node, ok := c.sections[name]
	if !ok || node.Kind == 0 || isNull(&node) {
		return defaults, nil
	}
	if err := checkNode(&node, reflect.TypeFor[T](), name); err != nil {
		return zero, fmt.Errorf("config section %s: %w", name, err)
	}
	out := defaults
	if err := node.Decode(&out); err != nil {
		return zero, fmt.Errorf("config section %s: %w: %w", name, ErrInvalidSection, err)
	}
	return out, nil
}
