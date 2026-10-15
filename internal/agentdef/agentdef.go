// EN: Package agentdef loads the canonical agent definition and renders it into client-specific forms.
// RU: Пакет agentdef загружает каноническое определение агента и отображает его в формы для клиентов.
package agentdef

import "errors"

// EN: ErrNotImplemented marks behavior that is not implemented yet.
// RU: ErrNotImplemented помечает поведение, которое еще не реализовано.
var ErrNotImplemented = errors.New("agentdef: not implemented")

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
func DefaultCatalog() Catalog { return nil }

// EN: Load reads agent.yaml and prompt.md from the agent directory; unknown fields are rejected.
// RU: Load читает agent.yaml и prompt.md из каталога агента; неизвестные поля отклоняются.
func Load(dir string) (*Definition, error) { return nil, ErrNotImplemented }

// EN: Lint validates tool names, placeholders and capability declarations against the catalog.
// RU: Lint проверяет имена инструментов, плейсхолдеры и объявления возможностей по каталогу.
func Lint(def *Definition, cat Catalog) error { return ErrNotImplemented }

// EN: Render returns the files of the definition for one client; the output is deterministic.
// RU: Render возвращает файлы определения для одного клиента; результат детерминирован.
func Render(def *Definition, client Client) ([]File, error) { return nil, ErrNotImplemented }

// EN: Check re-renders the definition in memory and returns the root-relative paths of rendered files that are
// EN: missing or differ from the files under root.
// RU: Check заново отображает определение в памяти и возвращает пути отображенных файлов относительно корня,
// RU: которые отсутствуют или отличаются от файлов под root.
func Check(root string, def *Definition) ([]string, error) { return nil, ErrNotImplemented }
