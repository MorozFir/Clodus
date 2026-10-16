package setup

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"unicode/utf8"
)

// EN: BackupSuffix is appended to the Codex config.toml name for the one-time backup taken before the first change.
// RU: BackupSuffix добавляется к имени config.toml Codex для однократной резервной копии перед первым изменением.
const BackupSuffix = ".clodus.bak"

// EN: tomlLine is one source line with its classification by the scanner.
// RU: tomlLine - одна строка источника с классификацией сканера.
type tomlLine struct {
	text    string
	header  []string // EN: key path of a table header, nil for other lines. / RU: путь ключа заголовка таблицы, nil для прочих строк.
	content bool     // EN: the line is neither blank nor a comment. / RU: строка не пустая и не комментарий.
}

// EN: MergeCodexTOML returns the config.toml content with the `[mcp_servers.clodus]` table set to entry; every other
// EN: byte of old is preserved, an existing table with its sub-tables is replaced in place.
// RU: MergeCodexTOML возвращает содержимое config.toml с таблицей `[mcp_servers.clodus]`, заданной как entry; остальные
// RU: байты old сохраняются, существующая таблица с вложенными таблицами заменяется на месте.
func MergeCodexTOML(old []byte, entry MCPEntry) ([]byte, error) {
	table, err := renderClodusTable(entry)
	if err != nil {
		return nil, err
	}
	lines := scanTOML(string(old))

	var sb strings.Builder
	replaced := false
	for i := 0; i < len(lines); {
		if !isClodusHeader(lines[i].header) {
			sb.WriteString(lines[i].text)
			i++
			continue
		}
		// EN: the span runs to the next foreign table header, minus trailing blank and comment lines.
		// RU: участок идет до заголовка чужой таблицы без хвостовых пустых строк и комментариев.
		end := i + 1
		last := i
		for ; end < len(lines); end++ {
			if lines[end].header != nil && !isClodusHeader(lines[end].header) {
				break
			}
			if lines[end].content {
				last = end
			}
		}
		if !replaced {
			sb.WriteString(table)
			replaced = true
		}
		for k := last + 1; k < end; k++ {
			sb.WriteString(lines[k].text)
		}
		i = end
	}
	if replaced {
		return []byte(sb.String()), nil
	}
	sep := ""
	switch {
	case len(old) == 0:
	case old[len(old)-1] == '\n':
		sep = "\n"
	default:
		sep = "\n\n"
	}
	return []byte(string(old) + sep + table), nil
}

// EN: CodexConfigPath returns the path of the Codex config.toml for env: CodexConfig, else $CODEX_HOME, else ~/.codex.
// RU: CodexConfigPath возвращает путь config.toml Codex для env: CodexConfig, затем $CODEX_HOME, затем ~/.codex.
func CodexConfigPath(env Env) (string, error) {
	if env.CodexConfig != "" {
		return env.CodexConfig, nil
	}
	lookup := env.LookupEnv
	if lookup == nil {
		lookup = os.LookupEnv
	}
	if dir, ok := lookup("CODEX_HOME"); ok && dir != "" {
		return filepath.Join(dir, "config.toml"), nil
	}
	if home, ok := lookup("HOME"); ok && home != "" {
		return filepath.Join(home, ".codex", "config.toml"), nil
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return "", fmt.Errorf("locate codex config: %w", err)
	}
	return filepath.Join(home, ".codex", "config.toml"), nil
}

// EN: renderClodusTable renders the `[mcp_servers.clodus]` table with values escaped as TOML basic strings.
// RU: renderClodusTable формирует таблицу `[mcp_servers.clodus]` со значениями, экранированными как базовые строки TOML.
func renderClodusTable(entry MCPEntry) (string, error) {
	command, err := tomlString(entry.Command)
	if err != nil {
		return "", fmt.Errorf("encode command: %w", err)
	}
	args := make([]string, 0, len(entry.Args))
	for _, a := range entry.Args {
		s, serr := tomlString(a)
		if serr != nil {
			return "", fmt.Errorf("encode argument: %w", serr)
		}
		args = append(args, s)
	}
	return "[mcp_servers.clodus]\ncommand = " + command + "\nargs = [" + strings.Join(args, ", ") + "]\n", nil
}

// EN: tomlString encodes s as a TOML basic string.
// RU: tomlString кодирует s как базовую строку TOML.
func tomlString(s string) (string, error) {
	if !utf8.ValidString(s) {
		return "", fmt.Errorf("value %q is not valid UTF-8", s)
	}
	var sb strings.Builder
	sb.WriteByte('"')
	for _, r := range s {
		switch {
		case r == '"':
			sb.WriteString(`\"`)
		case r == '\\':
			sb.WriteString(`\\`)
		case r == '\n':
			sb.WriteString(`\n`)
		case r == '\t':
			sb.WriteString(`\t`)
		case r == '\r':
			sb.WriteString(`\r`)
		case r == '\b':
			sb.WriteString(`\b`)
		case r == '\f':
			sb.WriteString(`\f`)
		case r < 0x20 || r == 0x7f:
			sb.WriteString(`\u` + fmt.Sprintf("%04X", r))
		default:
			sb.WriteRune(r)
		}
	}
	sb.WriteByte('"')
	return sb.String(), nil
}

// EN: isClodusHeader reports whether the key path names the clodus MCP table or one of its sub-tables.
// RU: isClodusHeader сообщает, называет ли путь ключа MCP-таблицу clodus или ее вложенную таблицу.
func isClodusHeader(path []string) bool {
	return len(path) >= 2 && path[0] == "mcp_servers" && path[1] == "clodus"
}

// EN: scanTOML splits the text into lines and finds table headers outside of multi-line strings and arrays.
// RU: scanTOML делит текст на строки и находит заголовки таблиц вне многострочных строк и массивов.
func scanTOML(text string) []tomlLine {
	var out []tomlLine
	multi := ""
	depth := 0
	for len(text) > 0 {
		end := strings.IndexByte(text, '\n') + 1
		if end == 0 {
			end = len(text)
		}
		raw := text[:end]
		text = text[end:]
		line := tomlLine{text: raw}
		trimmed := strings.TrimSpace(raw)
		switch {
		case multi == "" && depth == 0 && strings.HasPrefix(trimmed, "["):
			line.header = parseTOMLHeader(trimmed)
			line.content = true
		default:
			line.content = multi != "" || (trimmed != "" && !strings.HasPrefix(trimmed, "#"))
			multi, depth = scanTOMLValue(raw, multi, depth)
		}
		out = append(out, line)
	}
	return out
}

// EN: scanTOMLValue advances the multi-line string and bracket state over one line.
// RU: scanTOMLValue продвигает состояние многострочной строки и скобок по одной строке.
func scanTOMLValue(line, multi string, depth int) (string, int) {
	for i := 0; i < len(line); i++ {
		if multi != "" {
			switch {
			case multi == `"""` && line[i] == '\\':
				i++
			case strings.HasPrefix(line[i:], multi):
				i += 2
				multi = ""
			}
			continue
		}
		switch c := line[i]; c {
		case '#':
			return multi, depth
		case '"', '\'':
			if strings.HasPrefix(line[i:], strings.Repeat(string(c), 3)) {
				multi = strings.Repeat(string(c), 3)
				i += 2
				continue
			}
			i = skipQuoted(line, i)
		case '[', '{':
			depth++
		case ']', '}':
			if depth > 0 {
				depth--
			}
		}
	}
	return multi, depth
}

// EN: skipQuoted returns the index of the closing quote of the single-line string that starts at i.
// RU: skipQuoted возвращает индекс закрывающей кавычки однострочной строки, начинающейся в i.
func skipQuoted(line string, i int) int {
	quote := line[i]
	for j := i + 1; j < len(line); j++ {
		if quote == '"' && line[j] == '\\' {
			j++
			continue
		}
		if line[j] == quote {
			return j
		}
	}
	return len(line)
}

// EN: parseTOMLHeader returns the key path of a `[a.b]` or `[[a.b]]` header, or an empty non-nil path when it is malformed.
// RU: parseTOMLHeader возвращает путь ключа заголовка `[a.b]` или `[[a.b]]` либо пустой непустой-nil путь при ошибке разбора.
func parseTOMLHeader(s string) []string {
	path := []string{}
	i := 1
	if strings.HasPrefix(s, "[[") {
		i = 2
	}
	for i < len(s) {
		for i < len(s) && (s[i] == ' ' || s[i] == '\t') {
			i++
		}
		if i >= len(s) {
			break
		}
		var part string
		switch s[i] {
		case '"':
			j := skipQuoted(s, i)
			if j >= len(s) {
				return []string{}
			}
			unq, err := strconv.Unquote(s[i : j+1])
			if err != nil {
				return []string{}
			}
			part, i = unq, j+1
		case '\'':
			j := skipQuoted(s, i)
			if j >= len(s) {
				return []string{}
			}
			part, i = s[i+1:j], j+1
		default:
			j := i
			for j < len(s) && isBareKeyChar(s[j]) {
				j++
			}
			if j == i {
				return path
			}
			part, i = s[i:j], j
		}
		path = append(path, part)
		for i < len(s) && (s[i] == ' ' || s[i] == '\t') {
			i++
		}
		if i < len(s) && s[i] == '.' {
			i++
			continue
		}
		break
	}
	return path
}

// EN: isBareKeyChar reports whether c is allowed in a bare TOML key.
// RU: isBareKeyChar сообщает, допустим ли c в простом ключе TOML.
func isBareKeyChar(c byte) bool {
	return c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c == '_' || c == '-'
}
