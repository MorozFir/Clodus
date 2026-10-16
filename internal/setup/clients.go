package setup

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"

	"github.com/MorozFir/clodus/internal/agentdef"
)

// EN: mcpJSONName is the project-scope MCP configuration file of Claude Code.
// RU: mcpJSONName - файл MCP-конфигурации Claude Code уровня проекта.
const mcpJSONName = ".mcp.json"

// EN: MCPEntry is the stdio MCP server entry registered in a client: the executable and its arguments.
// RU: MCPEntry - запись stdio MCP-сервера, регистрируемая в клиенте: исполняемый файл и его аргументы.
type MCPEntry struct {
	Command string
	Args    []string
}

// EN: DefaultMCPEntry is the entry for the installed binary (`clodus serve --mcp`); binary is the executable name or path.
// RU: DefaultMCPEntry - запись для установленного бинарного файла (`clodus serve --mcp`); binary - имя или путь файла.
func DefaultMCPEntry(binary string) MCPEntry {
	return MCPEntry{Command: binary, Args: []string{"serve", "--mcp"}}
}

// EN: DetectClients reports, per client, whether its executable (`claude`, `codex`) is on the path.
// RU: DetectClients сообщает по каждому клиенту, найден ли его исполняемый файл (`claude`, `codex`) в пути.
func DetectClients(env Env) map[agentdef.Client]bool {
	look := env.LookPath
	if look == nil {
		look = exec.LookPath
	}
	found := func(name string) bool {
		_, err := look(name)
		return err == nil
	}
	return map[agentdef.Client]bool{
		agentdef.ClientClaude: found("claude"),
		agentdef.ClientCodex:  found("codex"),
	}
}

// EN: MergeMCPJSON returns the `.mcp.json` content with the `clodus` server set to entry, keeping every other key and server.
// RU: MergeMCPJSON возвращает содержимое `.mcp.json` с сервером `clodus`, заданным как entry, сохраняя все остальные ключи и серверы.
func MergeMCPJSON(old []byte, entry MCPEntry) ([]byte, error) {
	doc := map[string]any{}
	if len(bytes.TrimSpace(old)) > 0 {
		dec := json.NewDecoder(bytes.NewReader(old))
		dec.UseNumber()
		var v any
		if err := dec.Decode(&v); err != nil {
			return nil, fmt.Errorf("parse %s: %w", mcpJSONName, err)
		}
		if _, err := dec.Token(); !errors.Is(err, io.EOF) {
			return nil, fmt.Errorf("parse %s: unexpected data after the top-level value", mcpJSONName)
		}
		obj, ok := v.(map[string]any)
		if !ok {
			return nil, fmt.Errorf("parse %s: the top-level value is not an object", mcpJSONName)
		}
		doc = obj
	}
	servers := map[string]any{}
	if raw, present := doc["mcpServers"]; present {
		obj, ok := raw.(map[string]any)
		if !ok {
			return nil, fmt.Errorf("parse %s: mcpServers is not an object", mcpJSONName)
		}
		servers = obj
	}
	args := make([]any, 0, len(entry.Args))
	for _, a := range entry.Args {
		args = append(args, a)
	}
	servers["clodus"] = map[string]any{"type": "stdio", "command": entry.Command, "args": args}
	doc["mcpServers"] = servers

	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	enc.SetIndent("", "  ")
	if err := enc.Encode(doc); err != nil {
		return nil, fmt.Errorf("encode %s: %w", mcpJSONName, err)
	}
	return buf.Bytes(), nil
}

// EN: RegisterClaude writes the `clodus` entry into `<root>/.mcp.json` and renders the Claude Code form of the agent;
// EN: it returns the root-relative paths of the files that changed.
// RU: RegisterClaude записывает запись `clodus` в `<root>/.mcp.json` и отображает форму агента для Claude Code;
// RU: возвращает пути измененных файлов относительно корня.
func RegisterClaude(env Env, def *agentdef.Definition, entry MCPEntry) (changed []string, err error) {
	target := filepath.Join(env.Root, mcpJSONName)
	if info, lerr := os.Lstat(target); lerr == nil && info.Mode()&os.ModeSymlink != 0 {
		return nil, fmt.Errorf("write %s: %w: the file is a symlink", mcpJSONName, agentdef.ErrUnsafePath)
	}
	old, mode, err := readExisting(target, 0o644)
	if err != nil {
		return nil, fmt.Errorf("read %s: %w", mcpJSONName, err)
	}
	merged, err := MergeMCPJSON(old, entry)
	if err != nil {
		return nil, err
	}
	forms, err := installForms(env.Root, def, agentdef.ClientClaude)
	if err != nil {
		return nil, err
	}
	if !bytes.Equal(old, merged) {
		if err = writeFileAtomic(target, merged, mode); err != nil {
			return nil, fmt.Errorf("write %s: %w", mcpJSONName, err)
		}
		changed = append(changed, mcpJSONName)
	}
	return append(changed, forms...), nil
}

// EN: RegisterCodex writes the `clodus` table into the Codex config.toml (after a one-time backup) and renders the Codex
// EN: form of the agent; it returns the paths of the files that changed.
// RU: RegisterCodex записывает таблицу `clodus` в config.toml Codex (после однократной резервной копии) и отображает форму
// RU: агента для Codex; возвращает пути измененных файлов.
func RegisterCodex(env Env, def *agentdef.Definition, entry MCPEntry) (changed []string, err error) {
	path, err := CodexConfigPath(env)
	if err != nil {
		return nil, err
	}
	if changed, err = writeCodexConfig(path, entry); err != nil {
		return nil, err
	}
	forms, err := installForms(env.Root, def, agentdef.ClientCodex)
	if err != nil {
		return nil, err
	}
	return append(changed, forms...), nil
}

// EN: writeCodexConfig merges the entry into the config at path; it backs up the first state before the first change.
// RU: writeCodexConfig вносит запись в конфигурацию по пути path; перед первым изменением сохраняет исходное состояние.
func writeCodexConfig(path string, entry MCPEntry) ([]string, error) {
	target := path
	if resolved, rerr := filepath.EvalSymlinks(path); rerr == nil {
		target = resolved
	}
	old, mode, err := readExisting(target, 0o600)
	if err != nil {
		return nil, fmt.Errorf("read codex config %s: %w", path, err)
	}
	merged, err := MergeCodexTOML(old, entry)
	if err != nil {
		return nil, fmt.Errorf("merge codex config %s: %w", path, err)
	}
	if bytes.Equal(old, merged) {
		return nil, nil
	}
	dir := filepath.Dir(target)
	if err = os.MkdirAll(dir, 0o700); err != nil {
		return nil, fmt.Errorf("create codex config directory %s: %w", dir, err)
	}
	if _, serr := os.Stat(target); serr == nil {
		if err = writeBackup(target+BackupSuffix, old); err != nil {
			return nil, err
		}
	}
	if err = writeFileAtomic(target, merged, mode); err != nil {
		return nil, fmt.Errorf("write codex config %s: %w", path, err)
	}
	return []string{path}, nil
}

// EN: writeBackup stores data at path with mode 0600 unless a backup of that name already exists.
// RU: writeBackup сохраняет data по пути path с правами 0600, если резервной копии с таким именем еще нет.
func writeBackup(path string, data []byte) error {
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o600) //nolint:gosec // G304: the path is the config path plus a fixed suffix. / путь - путь конфигурации с фиксированным суффиксом.
	if errors.Is(err, os.ErrExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("create backup %s: %w", path, err)
	}
	_, werr := f.Write(data)
	cerr := f.Close()
	if err = errors.Join(werr, cerr); err != nil {
		_ = os.Remove(path)
		return fmt.Errorf("write backup %s: %w", path, err)
	}
	return nil
}

// EN: installForms renders the form of the agent for one client and writes the files whose content differs; it returns
// EN: their root-relative paths.
// RU: installForms отображает форму агента для одного клиента и записывает файлы с отличающимся содержимым; возвращает
// RU: их пути относительно корня.
func installForms(root string, def *agentdef.Definition, client agentdef.Client) ([]string, error) {
	files, err := agentdef.Render(def, client)
	if err != nil {
		return nil, fmt.Errorf("render agent for %s: %w", client, err)
	}
	var stale []agentdef.File
	var paths []string
	for _, f := range files {
		current, rerr := os.ReadFile(filepath.Join(root, filepath.FromSlash(f.Path))) //nolint:gosec // G304: a fixed rendered target under the root. / фиксированный отображаемый путь под корнем.
		if rerr == nil && bytes.Equal(current, f.Content) {
			continue
		}
		stale = append(stale, f)
		paths = append(paths, f.Path)
	}
	if len(stale) == 0 {
		return nil, nil
	}
	if err = agentdef.Write(root, stale); err != nil {
		return nil, fmt.Errorf("install agent for %s: %w", client, err)
	}
	return paths, nil
}

// EN: readExisting returns the content and permissions of the file; a missing file gives empty content and defaultMode.
// RU: readExisting возвращает содержимое и права файла; отсутствующий файл дает пустое содержимое и defaultMode.
func readExisting(path string, defaultMode os.FileMode) ([]byte, os.FileMode, error) {
	data, err := os.ReadFile(path) //nolint:gosec // G304: the caller passes a fixed configuration path. / вызывающий передает фиксированный путь конфигурации.
	if errors.Is(err, os.ErrNotExist) {
		return nil, defaultMode, nil
	}
	if err != nil {
		return nil, 0, fmt.Errorf("read %s: %w", path, err)
	}
	info, err := os.Stat(path)
	if err != nil {
		return nil, 0, fmt.Errorf("stat %s: %w", path, err)
	}
	return data, info.Mode().Perm(), nil
}

// EN: writeFileAtomic replaces the file through a temporary file in the same directory and a rename.
// RU: writeFileAtomic заменяет файл через временный файл в том же каталоге и переименование.
func writeFileAtomic(path string, data []byte, mode os.FileMode) error {
	dir := filepath.Dir(path)
	tmp, err := os.CreateTemp(dir, ".clodus-*.tmp")
	if err != nil {
		return fmt.Errorf("create temporary file in %s: %w", dir, err)
	}
	name := tmp.Name()
	_, werr := tmp.Write(data)
	cherr := tmp.Chmod(mode)
	serr := tmp.Sync()
	clerr := tmp.Close()
	if err = errors.Join(werr, cherr, serr, clerr); err != nil {
		_ = os.Remove(name)
		return fmt.Errorf("write temporary file %s: %w", name, err)
	}
	if err = os.Rename(name, path); err != nil {
		_ = os.Remove(name)
		return fmt.Errorf("replace %s: %w", path, err)
	}
	return nil
}
