package setup

import (
	"github.com/MorozFir/clodus/internal/agentdef"
)

// EN: MCPEntry is the stdio MCP server entry registered in a client: the executable and its arguments.
// RU: MCPEntry - запись stdio MCP-сервера, регистрируемая в клиенте: исполняемый файл и его аргументы.
type MCPEntry struct {
	Command string
	Args    []string
}

// EN: DefaultMCPEntry is the entry for the installed binary (`clodus serve --mcp`); binary is the executable name or path.
// RU: DefaultMCPEntry - запись для установленного бинарного файла (`clodus serve --mcp`); binary - имя или путь файла.
func DefaultMCPEntry(binary string) MCPEntry { return MCPEntry{} }

// EN: DetectClients reports, per client, whether its executable (`claude`, `codex`) is on the path.
// RU: DetectClients сообщает по каждому клиенту, найден ли его исполняемый файл (`claude`, `codex`) в пути.
func DetectClients(env Env) map[agentdef.Client]bool { return nil }

// EN: MergeMCPJSON returns the `.mcp.json` content with the `clodus` server set to entry, keeping every other key and server.
// RU: MergeMCPJSON возвращает содержимое `.mcp.json` с сервером `clodus`, заданным как entry, сохраняя все остальные ключи и серверы.
func MergeMCPJSON(old []byte, entry MCPEntry) ([]byte, error) { return nil, ErrNotImplemented }

// EN: RegisterClaude writes the `clodus` entry into `<root>/.mcp.json` and renders the Claude Code form of the agent;
// EN: it returns the root-relative paths of the files that changed.
// RU: RegisterClaude записывает запись `clodus` в `<root>/.mcp.json` и отображает форму агента для Claude Code;
// RU: возвращает пути измененных файлов относительно корня.
func RegisterClaude(env Env, def *agentdef.Definition, entry MCPEntry) (changed []string, err error) {
	return nil, ErrNotImplemented
}

// EN: RegisterCodex writes the `clodus` table into the Codex config.toml (after a one-time backup) and renders the Codex
// EN: form of the agent; it returns the paths of the files that changed.
// RU: RegisterCodex записывает таблицу `clodus` в config.toml Codex (после однократной резервной копии) и отображает форму
// RU: агента для Codex; возвращает пути измененных файлов.
func RegisterCodex(env Env, def *agentdef.Definition, entry MCPEntry) (changed []string, err error) {
	return nil, ErrNotImplemented
}
