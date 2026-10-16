package setup

// EN: BackupSuffix is appended to the Codex config.toml name for the one-time backup taken before the first change.
// RU: BackupSuffix добавляется к имени config.toml Codex для однократной резервной копии перед первым изменением.
const BackupSuffix = ".clodus.bak"

// EN: MergeCodexTOML returns the config.toml content with the `[mcp_servers.clodus]` table set to entry; every other
// EN: byte of old is preserved, an existing table with its sub-tables is replaced in place.
// RU: MergeCodexTOML возвращает содержимое config.toml с таблицей `[mcp_servers.clodus]`, заданной как entry; остальные
// RU: байты old сохраняются, существующая таблица с вложенными таблицами заменяется на месте.
func MergeCodexTOML(old []byte, entry MCPEntry) ([]byte, error) { return nil, ErrNotImplemented }

// EN: CodexConfigPath returns the path of the Codex config.toml for env: CodexConfig, else $CODEX_HOME, else ~/.codex.
// RU: CodexConfigPath возвращает путь config.toml Codex для env: CodexConfig, затем $CODEX_HOME, затем ~/.codex.
func CodexConfigPath(env Env) (string, error) { return "", ErrNotImplemented }
