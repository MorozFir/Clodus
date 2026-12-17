// EN: Package agentdef loads the canonical agent definition and renders it into client-specific forms.
// RU: Пакет agentdef загружает каноническое определение агента и отображает его в формы для клиентов.
package agentdef

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"

	"gopkg.in/yaml.v3"

	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: ErrNotImplemented marks behavior that is not implemented yet.
// RU: ErrNotImplemented помечает поведение, которое еще не реализовано.
var ErrNotImplemented = errors.New("agentdef: not implemented")

// EN: ErrInvalidName reports an agent name outside [a-z0-9-]+.
// RU: ErrInvalidName сообщает об имени агента вне [a-z0-9-]+.
var ErrInvalidName = errors.New("agentdef: invalid agent name")

// EN: ErrDrift reports rendered files that are missing or differ from the canonical definition.
// RU: ErrDrift сообщает об отображенных файлах, которые отсутствуют или отличаются от канонического определения.
var ErrDrift = errors.New("agentdef: rendered files drifted")

// EN: ErrUnsafePath reports an output path that leaves the root or passes through a symlink.
// RU: ErrUnsafePath сообщает о выходном пути, который выходит за корень или проходит через символическую ссылку.
var ErrUnsafePath = errors.New("agentdef: unsafe output path")

var namePattern = regexp.MustCompile(`^[a-z0-9-]+$`)

// EN: ValidName reports whether name is a safe agent name.
// RU: ValidName сообщает, является ли name безопасным именем агента.
func ValidName(name string) bool { return namePattern.MatchString(name) }

// EN: Client names a client the definition is rendered for.
// RU: Client называет клиента, для которого отображается определение.
type Client string

// EN: Supported clients.
// RU: Поддерживаемые клиенты.
const (
	ClientClaude Client = "claude"
	ClientCodex  Client = "codex"
)

// EN: Definition is the canonical, client-neutral agent definition (agent.yaml and prompt.md).
// EN: Capabilities maps a client to its abstract capability names (file_read, file_search, file_list, write_file)
// EN: and the client tool names that implement them.
// RU: Definition - каноническое, независимое от клиента определение агента (agent.yaml и prompt.md).
// RU: Capabilities сопоставляет клиента с абстрактными именами возможностей (file_read, file_search, file_list,
// RU: write_file) и именами инструментов клиента, которые их реализуют.
type Definition struct {
	Name         string                       `yaml:"name"`
	Description  string                       `yaml:"description"`
	Clients      []Client                     `yaml:"clients"`
	Tools        []string                     `yaml:"tools"`
	Capabilities map[Client]map[string]string `yaml:"capabilities"`
	// EN: Prompt is the raw body of prompt.md with placeholders.
	// RU: Prompt - исходное тело prompt.md с плейсхолдерами.
	Prompt string `yaml:"-"`
}

// EN: File is one rendered file; Path is relative to the root and uses forward slashes.
// RU: File - один отображенный файл; Path задан относительно корня и использует прямые слеши.
type File struct {
	Path    string
	Content []byte
}

// EN: Catalog is the set of research tool names a definition may reference.
// RU: Catalog - набор имен инструментов исследований, на которые может ссылаться определение.
type Catalog []string

// EN: DefaultCatalog returns the catalog of the registered research tools.
// RU: DefaultCatalog возвращает каталог зарегистрированных инструментов исследований.
func DefaultCatalog() Catalog {
	registered := tools.NewTools(nil)
	cat := make(Catalog, 0, len(registered))
	for _, t := range registered {
		cat = append(cat, t.Name)
	}
	return cat
}

// EN: Load reads agent.yaml and prompt.md from the agent directory; unknown fields are rejected.
// RU: Load читает agent.yaml и prompt.md из каталога агента; неизвестные поля отклоняются.
func Load(dir string) (*Definition, error) {
	raw, err := os.ReadFile(filepath.Join(dir, "agent.yaml")) //nolint:gosec // G304: the directory is an agent directory chosen by the operator.
	if err != nil {
		return nil, fmt.Errorf("read agent.yaml in %s: %w", dir, err)
	}
	dec := yaml.NewDecoder(bytes.NewReader(raw))
	dec.KnownFields(true)
	var def Definition
	if err := dec.Decode(&def); err != nil {
		return nil, fmt.Errorf("parse agent.yaml in %s: %w", dir, err)
	}
	if !ValidName(def.Name) {
		return nil, fmt.Errorf("load agent.yaml in %s: %w: %q", dir, ErrInvalidName, def.Name)
	}
	prompt, err := os.ReadFile(filepath.Join(dir, "prompt.md")) //nolint:gosec // G304: the directory is an agent directory chosen by the operator.
	if err != nil {
		return nil, fmt.Errorf("read prompt.md in %s: %w", dir, err)
	}
	def.Prompt = string(prompt)
	return &def, nil
}
