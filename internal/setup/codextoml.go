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
	table   []string // EN: key path of the table the line belongs to. / RU: путь ключа таблицы, которой принадлежит строка.
	stmt    int      // EN: index of the first line of the statement. / RU: индекс первой строки инструкции.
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
	lines, placed, err := replaceOtherShapes(lines, entry)
	if err != nil {
		return nil, err
	}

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
	if replaced || placed {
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
	var table []string
	stmt := 0
	for len(text) > 0 {
		end := strings.IndexByte(text, '\n') + 1
		if end == 0 {
			end = len(text)
		}
		raw := text[:end]
		text = text[end:]
		if multi == "" && depth == 0 {
			stmt = len(out)
		}
		line := tomlLine{text: raw, stmt: stmt}
		trimmed := strings.TrimSpace(raw)
		switch {
		case multi == "" && depth == 0 && strings.HasPrefix(trimmed, "["):
			line.header = parseTOMLHeader(trimmed)
			line.content = true
			table = line.header
		default:
			line.content = multi != "" || (trimmed != "" && !strings.HasPrefix(trimmed, "#"))
			multi, depth = scanTOMLValue(raw, multi, depth)
		}
		line.table = table
		out = append(out, line)
	}
	return out
}

// EN: replaceOtherShapes rewrites a clodus definition that is not a `[mcp_servers.clodus]` table: dotted keys, a `clodus`
// EN: key inside `[mcp_servers]` and a `clodus` entry of an inline `mcp_servers` table become one inline definition at
// EN: the place of the first of them (reported by the result flag); when the header table exists they are dropped.
// RU: replaceOtherShapes переписывает определение clodus не в виде таблицы `[mcp_servers.clodus]`: точечные ключи, ключ
// RU: `clodus` внутри `[mcp_servers]` и запись `clodus` встроенной таблицы `mcp_servers` становятся одним встроенным
// RU: определением на месте первого из них (о чем сообщает флаг результата); при наличии таблицы с заголовком они удаляются.
func replaceOtherShapes(lines []tomlLine, entry MCPEntry) ([]tomlLine, bool, error) {
	inline, err := renderInlineEntry(entry)
	if err != nil {
		return nil, false, err
	}
	hasHeader := false
	for _, l := range lines {
		if isClodusHeader(l.header) {
			hasHeader = true
		}
	}
	if hasHeader {
		inline = ""
	}
	out := make([]tomlLine, 0, len(lines))
	placed := false
	for i := 0; i < len(lines); {
		l := lines[i]
		j := i + 1
		for j < len(lines) && lines[j].stmt == i {
			j++
		}
		if l.header != nil || !l.content || isClodusHeader(l.table) {
			out = append(out, lines[i:j]...)
			i = j
			continue
		}
		path, next, ok := parseKeyPath(l.text, 0)
		full := append(append([]string{}, l.table...), path...)
		switch {
		case !ok:
			out = append(out, lines[i:j]...)
		case len(full) >= 2 && full[0] == "mcp_servers" && full[1] == "clodus":
			if inline != "" && !placed {
				placed = true
				key := "clodus"
				if len(l.table) == 0 {
					key = "mcp_servers.clodus"
				}
				out = append(out, tomlLine{text: key + " = " + inline + "\n", content: true, table: l.table, stmt: len(out)})
			}
		case len(full) == 1 && full[0] == "mcp_servers" && strings.HasPrefix(strings.TrimSpace(l.text[next:]), "{"):
			var sb strings.Builder
			for _, g := range lines[i:j] {
				sb.WriteString(g.text)
			}
			text := sb.String()
			if rewritten, done := rewriteInlineServers(text, next, inline, !placed); done {
				placed = placed || inline != ""
				text = rewritten
			}
			out = append(out, tomlLine{text: text, content: true, table: l.table, stmt: len(out)})
		default:
			out = append(out, lines[i:j]...)
		}
		i = j
	}
	return out, placed, nil
}

// EN: rewriteInlineServers sets the clodus entry of the inline table that starts after offset from in text to inline (drops
// EN: it when inline is empty); the entry is appended when absent and add is set.
// RU: rewriteInlineServers задает запись clodus встроенной таблицы, начинающейся после смещения from в text, равной inline
// RU: (удаляет ее при пустом inline); при отсутствии запись добавляется, если задан add.
func rewriteInlineServers(text string, from int, inline string, add bool) (string, bool) {
	open := strings.IndexByte(text[from:], '{')
	if open < 0 {
		return text, false
	}
	open += from
	segs, end := splitInlineTable(text, open)
	if end < 0 {
		return text, false
	}
	var kept []string
	found := false
	for _, seg := range segs {
		path, _, ok := parseKeyPath(strings.TrimLeft(seg, " \t\r\n"), 0)
		if !ok || len(path) == 0 || path[0] != "clodus" {
			kept = append(kept, seg)
			continue
		}
		if found || inline == "" {
			continue
		}
		found = true
		lead := seg[:len(seg)-len(strings.TrimLeft(seg, " \t\r\n"))]
		trail := seg[len(strings.TrimRight(seg, " \t\r\n")):]
		kept = append(kept, lead+"clodus = "+inline+trail)
	}
	if !found && inline != "" && add {
		switch {
		case len(kept) == 0 || strings.TrimSpace(strings.Join(kept, "")) == "":
			kept = []string{" clodus = " + inline + " "}
		default:
			last := kept[len(kept)-1]
			body := strings.TrimRight(last, " \t\r\n")
			kept[len(kept)-1] = body + ", clodus = " + inline + last[len(body):]
		}
	}
	return text[:open+1] + strings.Join(kept, ",") + text[end:], true
}

// EN: splitInlineTable splits the inline table that opens at text[open] into its entries at top-level commas and returns
// EN: the index of the closing brace, or -1 when it is missing.
// RU: splitInlineTable делит встроенную таблицу, открывающуюся в text[open], на записи по запятым верхнего уровня и
// RU: возвращает индекс закрывающей скобки либо -1, если ее нет.
func splitInlineTable(text string, open int) ([]string, int) {
	var segs []string
	depth := 1
	start := open + 1
	for i := open + 1; i < len(text); i++ {
		switch c := text[i]; c {
		case '"', '\'':
			if q := strings.Repeat(string(c), 3); strings.HasPrefix(text[i:], q) {
				i += 3
				for i < len(text) && !strings.HasPrefix(text[i:], q) {
					if c == '"' && text[i] == '\\' {
						i++
					}
					i++
				}
				i += 2
				continue
			}
			i = skipQuoted(text, i)
		case '#':
			for i < len(text) && text[i] != '\n' {
				i++
			}
		case '[', '{':
			depth++
		case ']':
			depth--
		case '}':
			depth--
			if depth == 0 {
				return append(segs, text[start:i]), i
			}
		case ',':
			if depth == 1 {
				segs = append(segs, text[start:i])
				start = i + 1
			}
		}
	}
	return nil, -1
}

// EN: renderInlineEntry renders the clodus definition as an inline table value.
// RU: renderInlineEntry формирует определение clodus как значение встроенной таблицы.
func renderInlineEntry(entry MCPEntry) (string, error) {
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
	return "{ command = " + command + ", args = [" + strings.Join(args, ", ") + "] }", nil
}

// EN: parseKeyPath parses a possibly dotted key at s[i:] followed by `=`; it returns the key path and the index after `=`.
// RU: parseKeyPath разбирает возможно составной ключ в s[i:], за которым идет `=`; возвращает путь ключа и индекс после `=`.
func parseKeyPath(s string, i int) ([]string, int, bool) {
	var path []string
	for {
		for i < len(s) && (s[i] == ' ' || s[i] == '\t') {
			i++
		}
		if i >= len(s) {
			return nil, 0, false
		}
		switch s[i] {
		case '"':
			j := skipQuoted(s, i)
			if j >= len(s) {
				return nil, 0, false
			}
			unq, err := strconv.Unquote(s[i : j+1])
			if err != nil {
				return nil, 0, false
			}
			path = append(path, unq)
			i = j + 1
		case '\'':
			j := skipQuoted(s, i)
			if j >= len(s) {
				return nil, 0, false
			}
			path = append(path, s[i+1:j])
			i = j + 1
		default:
			j := i
			for j < len(s) && isBareKeyChar(s[j]) {
				j++
			}
			if j == i {
				return nil, 0, false
			}
			path = append(path, s[i:j])
			i = j
		}
		for i < len(s) && (s[i] == ' ' || s[i] == '\t') {
			i++
		}
		if i < len(s) && s[i] == '.' {
			i++
			continue
		}
		if i < len(s) && s[i] == '=' {
			return path, i + 1, true
		}
		return nil, 0, false
	}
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
