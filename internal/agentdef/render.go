package agentdef

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"path"
	"path/filepath"
	"slices"
	"sort"
	"strings"

	"gopkg.in/yaml.v3"
)

// EN: claudeToolPrefix prefixes research tool names in the Claude Code form.
// RU: claudeToolPrefix - префикс имен инструментов исследований в форме Claude Code.
const claudeToolPrefix = "mcp__clodus__"

// EN: frontmatter is the ordered frontmatter of a rendered file; Tools is omitted when empty.
// RU: frontmatter - упорядоченный frontmatter отображенного файла; Tools опускается, когда пуст.
type frontmatter struct {
	Name        string `yaml:"name"`
	Description string `yaml:"description"`
	Tools       string `yaml:"tools,omitempty"`
}

// EN: resolve replaces every placeholder of the prompt with the tool name of the client.
// RU: resolve заменяет каждый плейсхолдер промпта именем инструмента клиента.
func resolve(def *Definition, client Client) (string, error) {
	if _, err := parsePlaceholders(def.Prompt); err != nil {
		return "", fmt.Errorf("resolve prompt of %s: %w", def.Name, err)
	}
	var failure error
	catalog := DefaultCatalog()
	out := placeholderPattern.ReplaceAllStringFunc(def.Prompt, func(m string) string {
		kind, name, _ := strings.Cut(strings.TrimSpace(m[2:len(m)-2]), ":")
		switch kind {
		case "tool":
			if !slices.Contains(catalog, name) && failure == nil {
				failure = fmt.Errorf("placeholder tool %q is not in the research tool set", name)
			}
			if client == ClientClaude {
				return claudeToolPrefix + name
			}
			return name
		case "cap":
			tool := def.Capabilities[client][name]
			if tool == "" && failure == nil {
				failure = fmt.Errorf("capability %q is not declared for client %s", name, client)
			}
			return tool
		}
		if failure == nil {
			failure = fmt.Errorf("placeholder kind %q is unknown", kind)
		}
		return m
	})
	if failure != nil {
		return "", fmt.Errorf("resolve prompt of %s: %w", def.Name, failure)
	}
	return out, nil
}

// EN: claudeTools builds the comma-separated tools value: research tools in order, then distinct capability tools.
// RU: claudeTools строит значение tools через запятую: инструменты исследований по порядку, затем уникальные инструменты возможностей.
func claudeTools(def *Definition) string {
	var list []string
	for _, t := range def.Tools {
		list = append(list, claudeToolPrefix+t)
	}
	for _, c := range capabilityOrder {
		tool := def.Capabilities[ClientClaude][c]
		if tool != "" && !slices.Contains(list, tool) {
			list = append(list, tool)
		}
	}
	return strings.Join(list, ", ")
}

// EN: Render returns the files of the definition for one client; the output is deterministic.
// RU: Render возвращает файлы определения для одного клиента; результат детерминирован.
func Render(def *Definition, client Client) ([]File, error) {
	if def == nil {
		return nil, errors.New("render definition: nil definition")
	}
	if !ValidName(def.Name) {
		return nil, fmt.Errorf("render definition: %w: %q", ErrInvalidName, def.Name)
	}
	if !slices.Contains(def.Clients, client) {
		return nil, fmt.Errorf("render %s: client %q is not declared", def.Name, client)
	}
	body, err := resolve(def, client)
	if err != nil {
		return nil, err
	}
	fm := frontmatter{Name: def.Name, Description: def.Description}
	var target string
	switch client {
	case ClientClaude:
		fm.Tools = claudeTools(def)
		target = path.Join(".claude", "agents", def.Name+".md")
	case ClientCodex:
		target = path.Join(".codex", def.Name, "SKILL.md")
	default:
		return nil, fmt.Errorf("render %s: unknown client %q", def.Name, client)
	}
	head, err := yaml.Marshal(fm)
	if err != nil {
		return nil, fmt.Errorf("render %s frontmatter: %w", def.Name, err)
	}
	body = strings.TrimRight(strings.ReplaceAll(body, "\r\n", "\n"), "\n")
	var buf bytes.Buffer
	buf.WriteString("---\n")
	buf.Write(head)
	buf.WriteString("---\n")
	fmt.Fprintf(&buf, "<!-- Generated from agents/%s/agent.yaml and agents/%s/prompt.md; edit the source and run `clodus agent render %s`. -->\n\n", def.Name, def.Name, def.Name)
	buf.WriteString(body)
	buf.WriteString("\n")
	return []File{{Path: target, Content: buf.Bytes()}}, nil
}

// EN: RenderAll renders every declared client in declaration order.
// RU: RenderAll отображает каждого объявленного клиента в порядке объявления.
func RenderAll(def *Definition) ([]File, error) {
	var all []File
	for _, c := range def.Clients {
		files, err := Render(def, c)
		if err != nil {
			return nil, err
		}
		all = append(all, files...)
	}
	return all, nil
}

// EN: Check re-renders the definition in memory and returns the root-relative paths of rendered files that are
// EN: missing or differ from the files under root.
// RU: Check заново отображает определение в памяти и возвращает пути отображенных файлов относительно корня,
// RU: которые отсутствуют или отличаются от файлов под root.
func Check(root string, def *Definition) ([]string, error) {
	files, err := RenderAll(def)
	if err != nil {
		return nil, fmt.Errorf("check %s: %w", def.Name, err)
	}
	absRoot, err := filepath.Abs(root)
	if err != nil {
		return nil, fmt.Errorf("check %s: resolve root %s: %w", def.Name, root, err)
	}
	realRoot, err := filepath.EvalSymlinks(absRoot)
	if err != nil {
		return nil, fmt.Errorf("check %s: resolve root %s: %w", def.Name, root, err)
	}
	drift := []string{}
	for _, f := range files {
		if err := checkTarget(realRoot, absRoot, f.Path); errors.Is(err, ErrUnsafePath) {
			drift = append(drift, f.Path)
			continue
		} else if err != nil {
			return nil, fmt.Errorf("check %s: %w", def.Name, err)
		}
		got, err := os.ReadFile(filepath.Join(root, filepath.FromSlash(f.Path))) //nolint:gosec // G304: the path is a fixed rendered target under the root.
		switch {
		case errors.Is(err, os.ErrNotExist):
			drift = append(drift, f.Path)
		case err != nil:
			return nil, fmt.Errorf("check %s: read %s: %w", def.Name, f.Path, err)
		case !bytes.Equal(got, f.Content):
			drift = append(drift, f.Path)
		}
	}
	sort.Strings(drift)
	return drift, nil
}

// EN: Write stores the files under root; it refuses paths that leave root or pass through a symlink.
// RU: Write сохраняет файлы под root; отказывает для путей, выходящих за root или проходящих через символическую ссылку.
func Write(root string, files []File) error {
	root, err := filepath.Abs(root)
	if err != nil {
		return fmt.Errorf("resolve root %s: %w", root, err)
	}
	realRoot, err := filepath.EvalSymlinks(root)
	if err != nil {
		return fmt.Errorf("resolve root %s: %w", root, err)
	}
	for _, f := range files {
		if err := checkTarget(realRoot, root, f.Path); err != nil {
			return err
		}
	}
	for _, f := range files {
		full := filepath.Join(root, filepath.FromSlash(f.Path))
		err := os.MkdirAll(filepath.Dir(full), 0o755) //nolint:gosec // G301: rendered files are committed and must stay readable.
		if err != nil {
			return fmt.Errorf("create directory for %s: %w", f.Path, err)
		}
		// EN: the directories now exist, so the check is repeated against the final layout.
		// RU: каталоги теперь существуют, поэтому проверка повторяется на итоговой структуре.
		if err = checkTarget(realRoot, root, f.Path); err != nil {
			return err
		}
		err = os.WriteFile(full, f.Content, 0o644) //nolint:gosec // G306: rendered files are committed and must stay readable.
		if err != nil {
			return fmt.Errorf("write %s: %w", f.Path, err)
		}
	}
	return nil
}

// EN: checkTarget verifies that no existing component of rel under root is a symlink and the result stays in root.
// RU: checkTarget проверяет, что ни один существующий компонент rel под root не является ссылкой и результат остается в root.
func checkTarget(realRoot, root, rel string) error {
	if !filepath.IsLocal(filepath.FromSlash(rel)) {
		return fmt.Errorf("%w: %s", ErrUnsafePath, rel)
	}
	cur := root
	for _, part := range strings.Split(rel, "/") {
		cur = filepath.Join(cur, part)
		info, err := os.Lstat(cur)
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("inspect %s: %w", rel, err)
		}
		if info.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("%w: %s passes through a symlink", ErrUnsafePath, rel)
		}
		resolved, err := filepath.EvalSymlinks(cur)
		if err != nil {
			return fmt.Errorf("resolve %s: %w", rel, err)
		}
		if resolved != realRoot && !strings.HasPrefix(resolved, realRoot+string(filepath.Separator)) {
			return fmt.Errorf("%w: %s leaves the root", ErrUnsafePath, rel)
		}
	}
	return nil
}
