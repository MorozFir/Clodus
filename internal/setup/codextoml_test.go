package setup_test

import (
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/agentdef"
	"github.com/MorozFir/clodus/internal/setup"
)

const bClodusHeader = "[mcp_servers.clodus]"

var (
	bTableLine = regexp.MustCompile(`(?m)^\s*\[`)
	bKeyLine   = regexp.MustCompile(`^\s*(command|args)\s*=\s*(.*?)\s*$`)
)

// EN: bParseStrings reads a sequence of TOML basic strings separated by commas; ok is false on any other syntax.
// RU: bParseStrings читает последовательность базовых строк TOML через запятую; ok равно false при ином синтаксисе.
func bParseStrings(s string) (out []string, ok bool) {
	i := 0
	for i < len(s) {
		switch s[i] {
		case ' ', '\t', ',':
			i++
		case '"':
			j := i + 1
			for j < len(s) && s[j] != '"' {
				if s[j] == '\\' {
					j++
				}
				j++
			}
			if j >= len(s) {
				return nil, false
			}
			v, err := strconv.Unquote(s[i : j+1])
			if err != nil {
				return nil, false
			}
			out = append(out, v)
			i = j + 1
		default:
			return nil, false
		}
	}
	return out, true
}

// EN: bParseClodusTable finds the single [mcp_servers.clodus] table and returns its command and args values.
// RU: bParseClodusTable находит единственную таблицу [mcp_servers.clodus] и возвращает ее значения command и args.
func bParseClodusTable(t testing.TB, text string) (command string, args []string) {
	t.Helper()
	lines := strings.Split(text, "\n")
	start, count := -1, 0
	for i, l := range lines {
		if strings.TrimSpace(l) == bClodusHeader {
			count++
			if start < 0 {
				start = i
			}
		}
	}
	require.Equal(t, 1, count, "exactly one %s header expected in:\n%s", bClodusHeader, text)
	var haveCommand, haveArgs bool
	for _, l := range lines[start+1:] {
		if strings.HasPrefix(strings.TrimSpace(l), "[") {
			break
		}
		m := bKeyLine.FindStringSubmatch(l)
		if m == nil {
			continue
		}
		switch m[1] {
		case "command":
			vals, ok := bParseStrings(m[2])
			require.True(t, ok && len(vals) == 1, "command is not one basic string: %q", m[2])
			command, haveCommand = vals[0], true
		case "args":
			require.True(t, strings.HasPrefix(m[2], "[") && strings.HasSuffix(m[2], "]"), "args is not a one-line array: %q", m[2])
			vals, ok := bParseStrings(m[2][1 : len(m[2])-1])
			require.True(t, ok, "args holds a value that is not a basic string: %q", m[2])
			args, haveArgs = vals, true
		}
	}
	require.True(t, haveCommand, "command key missing in the table:\n%s", text)
	require.True(t, haveArgs, "args key missing in the table:\n%s", text)
	return command, args
}

// EN: bAppendedTable returns the part of got after the prefix old, failing when old is not a prefix.
// RU: bAppendedTable возвращает часть got после префикса old и падает, если old не является префиксом.
func bAppendedTable(t testing.TB, got, old []byte) string {
	t.Helper()
	require.True(t, strings.HasPrefix(string(got), string(old)), "the original text is not an exact prefix of the result:\n%s", got)
	return string(got[len(old):])
}

// EN: The table is appended after the existing text with command and args.
// RU: Таблица добавляется после существующего текста с command и args.
func TestMergeCodexTOML_AppendsTableToExistingFile(t *testing.T) {
	entry := setup.DefaultMCPEntry("clodus")
	t.Run("file with trailing newline", func(t *testing.T) {
		old := []byte("model = \"o3\"\n\n[mcp_servers.other]\ncommand = \"other\"\n")

		got, err := setup.MergeCodexTOML(old, entry)

		require.NoError(t, err)
		added := bAppendedTable(t, got, old)
		assert.Contains(t, added, bClodusHeader)
		command, args := bParseClodusTable(t, string(got))
		assert.Equal(t, "clodus", command)
		assert.Equal(t, []string{"serve", "--mcp"}, args)
	})
	t.Run("file without trailing newline", func(t *testing.T) {
		old := []byte("model = \"o3\"")

		got, err := setup.MergeCodexTOML(old, entry)

		require.NoError(t, err)
		added := bAppendedTable(t, got, old)
		assert.True(t, strings.HasPrefix(added, "\n"), "the table starts on a new line, got %q", added)
		command, _ := bParseClodusTable(t, string(got))
		assert.Equal(t, "clodus", command)
	})
	t.Run("empty file", func(t *testing.T) {
		got, err := setup.MergeCodexTOML(nil, setup.DefaultMCPEntry("/opt/clodus"))

		require.NoError(t, err)
		assert.True(t, strings.HasPrefix(strings.TrimLeft(string(got), "\n"), bClodusHeader), "only the table is written, got %q", got)
		command, args := bParseClodusTable(t, string(got))
		assert.Equal(t, "/opt/clodus", command)
		assert.Equal(t, []string{"serve", "--mcp"}, args)
	})
}

// EN: Every comment, blank line, spacing and table of the original survives, including tables with a similar name.
// RU: Каждый комментарий, пустая строка, отступ и таблица оригинала сохраняются, включая таблицы с похожим именем.
func TestMergeCodexTOML_PreservesEverythingElseByteForByte(t *testing.T) {
	old := []byte("# Codex settings\r\n#   keep   this   spacing\r\nmodel   =   \"o3\"   # trailing note\n\n\t[ profiles.fast ]\nx = 1\n\n" +
		"[mcp_servers.clodus-extra]\ncommand = \"extra\"\n\n[mcp_servers.clodusx]\ncommand = \"x\"\n\n" +
		"[mcp_servers.other]\ncommand = \"o\"\nargs = [\"a\",\n  \"b\"]\nnote = \"юникод ✓\"\n")

	got, err := setup.MergeCodexTOML(old, setup.DefaultMCPEntry("clodus"))

	require.NoError(t, err)
	added := bAppendedTable(t, got, old)
	assert.Len(t, bTableLine.FindAllString(added, -1), 1, "only one table is added, got %q", added)
	command, _ := bParseClodusTable(t, string(got))
	assert.Equal(t, "clodus", command)
}

// EN: An existing clodus table with its sub-tables is replaced where it stands, the rest stays byte for byte.
// RU: Существующая таблица clodus с вложенными таблицами заменяется на месте, остальное остается байт в байт.
func TestMergeCodexTOML_ReplacesExistingClodusTableAndSubtables(t *testing.T) {
	entry := setup.DefaultMCPEntry("clodus")
	head := "# top comment\nmodel = \"o3\"\n\n[mcp_servers.other]\ncommand = \"other\"\n\n"
	table := "[mcp_servers.clodus]\ncommand = \"stale-binary\"\nargs = [\"x\"]\n\n[mcp_servers.clodus.env]\nSTALE_KEY = \"v\"\n\n"
	tail := "[mcp_servers.clodus-extra]\ncommand = \"extra\"\n\n[mcp_servers.after]\ncommand = \"after\"\n# trailing comment\n"

	t.Run("table in the middle", func(t *testing.T) {
		got, err := setup.MergeCodexTOML([]byte(head+table+tail), entry)

		require.NoError(t, err)
		text := string(got)
		assert.True(t, strings.HasPrefix(text, head), "text before the table changed:\n%s", text)
		assert.True(t, strings.HasSuffix(text, tail), "text after the table changed:\n%s", text)
		assert.NotContains(t, text, "stale-binary")
		assert.NotContains(t, text, "STALE_KEY")
		assert.NotContains(t, text, "[mcp_servers.clodus.env]")
		command, args := bParseClodusTable(t, text)
		assert.Equal(t, "clodus", command)
		assert.Equal(t, []string{"serve", "--mcp"}, args)
	})
	t.Run("table at the end", func(t *testing.T) {
		got, err := setup.MergeCodexTOML([]byte(head+table), entry)

		require.NoError(t, err)
		text := string(got)
		assert.True(t, strings.HasPrefix(text, head), "text before the table changed:\n%s", text)
		assert.NotContains(t, text, "stale-binary")
		assert.NotContains(t, text, "STALE_KEY")
		command, _ := bParseClodusTable(t, text)
		assert.Equal(t, "clodus", command)
	})
	t.Run("table at the start", func(t *testing.T) {
		got, err := setup.MergeCodexTOML([]byte(table+tail), entry)

		require.NoError(t, err)
		text := string(got)
		assert.True(t, strings.HasSuffix(text, tail), "text after the table changed:\n%s", text)
		assert.NotContains(t, text, "stale-binary")
		command, _ := bParseClodusTable(t, text)
		assert.Equal(t, "clodus", command)
	})
	t.Run("merging the result again is a no-op", func(t *testing.T) {
		once, err := setup.MergeCodexTOML([]byte(head+table+tail), entry)
		require.NoError(t, err)

		twice, err := setup.MergeCodexTOML(once, entry)

		require.NoError(t, err)
		assert.Equal(t, string(once), string(twice))
	})
}

// EN: Quotes, backslashes, control characters, hash signs and non-ASCII text are escaped as TOML basic strings.
// RU: Кавычки, обратные косые черты, управляющие символы, знаки решетки и не-ASCII текст экранируются как базовые строки TOML.
func TestMergeCodexTOML_EscapesSpecialCharacters(t *testing.T) {
	entry := setup.MCPEntry{
		Command: "C:\\Program Files\\clodus \"x\".exe",
		Args:    []string{"a\"b", "c\\d", "line\nbreak", "tab\there", "# not a comment", "[mcp_servers.evil]", "юникод ✓", ""},
	}

	got, err := setup.MergeCodexTOML([]byte("model = \"o3\"\n"), entry)

	require.NoError(t, err)
	text := string(got)
	assert.Len(t, bTableLine.FindAllString(text, -1), 1, "a value never starts a table, got:\n%s", text)
	command, args := bParseClodusTable(t, text)
	assert.Equal(t, entry.Command, command)
	assert.Equal(t, entry.Args, args)
}

// EN: A missing file is created holding the table; a missing directory is created with mode 0700, the file with 0600.
// RU: Отсутствующий файл создается с таблицей; отсутствующий каталог создается с правами 0700, файл с 0600.
func TestMergeCodexTOML_CreatesMissingFileWithMode0600(t *testing.T) {
	f := bNewFixture(t)
	_, statErr := os.Stat(filepath.Dir(f.codex))
	require.ErrorIs(t, statErr, os.ErrNotExist)

	changed, err := setup.RegisterCodex(f.env, bDef(t), setup.DefaultMCPEntry("clodus"))

	require.NoError(t, err)
	assert.Contains(t, changed, f.codex)
	dirInfo, err := os.Stat(filepath.Dir(f.codex))
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o700), dirInfo.Mode().Perm())
	fileInfo, err := os.Stat(f.codex)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o600), fileInfo.Mode().Perm())
	command, args := bParseClodusTable(t, string(bRead(t, f.codex)))
	assert.Equal(t, "clodus", command)
	assert.Equal(t, []string{"serve", "--mcp"}, args)
	_, bakErr := os.Stat(f.codex + setup.BackupSuffix)
	assert.ErrorIs(t, bakErr, os.ErrNotExist, "there is nothing to back up when the file did not exist")
}

// EN: bRandTOML builds a random TOML text that has no [mcp_servers.clodus] table or sub-table.
// RU: bRandTOML строит случайный TOML-текст без таблицы [mcp_servers.clodus] и ее подтаблиц.
func bRandTOML(r *rand.Rand) string {
	tables := []string{"a", "b.c", "mcp_servers.other", "mcp_servers.clodus-extra", "mcp_servers.clodusx", "profiles.\"x y\"", "model_providers.z"}
	values := []string{`"text"`, `42`, `true`, `["a", "b"]`, `{ k = "v" }`, `"quoted \" and \\ slash"`, `"# not a comment"`}
	var sb strings.Builder
	for range r.Intn(12) {
		indent := strings.Repeat(" ", r.Intn(3))
		switch r.Intn(5) {
		case 0:
			sb.WriteString("\n")
		case 1:
			fmt.Fprintf(&sb, "%s# comment %d\n", indent, r.Intn(100))
		case 2:
			fmt.Fprintf(&sb, "%s[%s]\n", indent, tables[r.Intn(len(tables))])
		default:
			fmt.Fprintf(&sb, "%skey%d = %s%s\n", indent, r.Intn(20), values[r.Intn(len(values))], []string{"", "  # note"}[r.Intn(2)])
		}
	}
	text := sb.String()
	if r.Intn(3) == 0 {
		text = strings.TrimRight(text, "\n")
	}
	return text
}

// EN: For any text without the clodus table the result keeps the text as an exact prefix and merging twice equals merging once.
// RU: Для любого текста без таблицы clodus результат содержит текст как точный префикс, а двойное слияние равно одному.
func TestMergeCodexTOML_PropertyPrefixAndIdempotent(t *testing.T) {
	r := rand.New(rand.NewSource(20261016))
	entry := setup.DefaultMCPEntry("clodus")

	for i := 0; i < 200; i++ {
		old := bRandTOML(r)

		once, err := setup.MergeCodexTOML([]byte(old), entry)

		require.NoError(t, err, "case %d: %q", i, old)
		require.True(t, strings.HasPrefix(string(once), old), "case %d: the original is not a prefix of the result\noriginal: %q\nresult: %q", i, old, once)
		twice, err := setup.MergeCodexTOML(once, entry)
		require.NoError(t, err, "case %d", i)
		assert.Equal(t, string(once), string(twice), "case %d: merging twice differs from merging once (original %q)", i, old)
		assert.Equal(t, 1, strings.Count(string(once), bClodusHeader), "case %d", i)
	}
}

// EN: Codex registration writes the table into the config, keeps other content and installs the Codex form only.
// RU: Регистрация Codex записывает таблицу в конфигурацию, сохраняет прочее содержимое и устанавливает только форму Codex.
func TestRegisterCodex_WritesConfigAndInstallsForm(t *testing.T) {
	f := bNewFixture(t)
	def := bDef(t)
	original := []byte("model = \"o3\"\n# keep me\n[mcp_servers.other]\ncommand = \"other\"\n")
	bWrite(t, f.codex, original, 0o600)

	changed, err := setup.RegisterCodex(f.env, def, setup.DefaultMCPEntry("clodus"))

	require.NoError(t, err)
	assert.ElementsMatch(t, []string{f.codex, ".codex/researcher/SKILL.md"}, changed)
	got := bRead(t, f.codex)
	assert.NotEmpty(t, bAppendedTable(t, got, original))
	command, args := bParseClodusTable(t, string(got))
	assert.Equal(t, "clodus", command)
	assert.Equal(t, []string{"serve", "--mcp"}, args)
	files, rerr := agentdef.Render(def, agentdef.ClientCodex)
	require.NoError(t, rerr)
	require.Len(t, files, 1)
	assert.Equal(t, string(files[0].Content), string(bRead(t, filepath.Join(f.root, ".codex", "researcher", "SKILL.md"))))
	_, statErr := os.Stat(filepath.Join(f.root, ".claude"))
	assert.ErrorIs(t, statErr, os.ErrNotExist, "the Claude form is not rendered for Codex")
}

// EN: The config path is the override, else $CODEX_HOME/config.toml, else ~/.codex/config.toml.
// RU: Путь конфигурации - переопределение, иначе $CODEX_HOME/config.toml, иначе ~/.codex/config.toml.
func TestRegisterCodex_HonoursCodexHomeAndOverride(t *testing.T) {
	t.Run("override wins", func(t *testing.T) {
		f := bNewFixture(t)
		f.env.LookupEnv = func(key string) (string, bool) {
			return map[string]string{"HOME": f.home, "CODEX_HOME": filepath.Join(f.home, "ignored")}[key], true
		}

		path, err := setup.CodexConfigPath(f.env)

		require.NoError(t, err)
		assert.Equal(t, f.codex, path)
	})
	t.Run("codex home", func(t *testing.T) {
		f := bNewFixture(t)
		codexHome := filepath.Join(f.home, "custom-codex")
		t.Setenv("CODEX_HOME", codexHome)
		f.env.CodexConfig = ""
		f.env.LookupEnv = func(key string) (string, bool) {
			v, ok := map[string]string{"HOME": f.home, "CODEX_HOME": codexHome}[key]
			return v, ok
		}

		path, err := setup.CodexConfigPath(f.env)

		require.NoError(t, err)
		assert.Equal(t, filepath.Join(codexHome, "config.toml"), path)
	})
	t.Run("home default", func(t *testing.T) {
		f := bNewFixture(t)
		f.env.CodexConfig = ""

		path, err := setup.CodexConfigPath(f.env)

		require.NoError(t, err)
		assert.Equal(t, filepath.Join(f.home, ".codex", "config.toml"), path)
	})
	t.Run("registration writes to codex home", func(t *testing.T) {
		f := bNewFixture(t)
		codexHome := filepath.Join(f.home, "custom-codex")
		t.Setenv("CODEX_HOME", codexHome)
		f.env.CodexConfig = ""
		f.env.LookupEnv = func(key string) (string, bool) {
			v, ok := map[string]string{"HOME": f.home, "CODEX_HOME": codexHome}[key]
			return v, ok
		}

		_, err := setup.RegisterCodex(f.env, bDef(t), setup.DefaultMCPEntry("clodus"))

		require.NoError(t, err)
		command, _ := bParseClodusTable(t, string(bRead(t, filepath.Join(codexHome, "config.toml"))))
		assert.Equal(t, "clodus", command)
	})
}

// EN: A config that the merge changes is first copied byte for byte to config.toml.clodus.bak with mode 0600.
// RU: Конфигурация, которую меняет слияние, сначала копируется байт в байт в config.toml.clodus.bak с правами 0600.
func TestRegisterCodex_BacksUpExistingConfigBeforeChange(t *testing.T) {
	f := bNewFixture(t)
	original := []byte("model = \"o3\"\r\n# note\n[mcp_servers.other]\ncommand = \"other\"")
	bWrite(t, f.codex, original, 0o644)

	changed, err := setup.RegisterCodex(f.env, bDef(t), setup.DefaultMCPEntry("clodus"))

	require.NoError(t, err)
	assert.Equal(t, ".clodus.bak", setup.BackupSuffix)
	backup := filepath.Join(filepath.Dir(f.codex), "config.toml.clodus.bak")
	assert.Equal(t, string(original), string(bRead(t, backup)))
	info, err := os.Stat(backup)
	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o600), info.Mode().Perm())
	assert.Contains(t, changed, f.codex)
	assert.NotEqual(t, string(original), string(bRead(t, f.codex)), "the config itself changed")
}

// EN: A later change never overwrites the first backup, the state before clodus.
// RU: Последующее изменение никогда не перезаписывает первую резервную копию - состояние до clodus.
func TestRegisterCodex_KeepsFirstBackupOnLaterChanges(t *testing.T) {
	f := bNewFixture(t)
	original := []byte("model = \"o3\"\n")
	bWrite(t, f.codex, original, 0o600)
	def := bDef(t)
	_, err := setup.RegisterCodex(f.env, def, setup.DefaultMCPEntry("clodus"))
	require.NoError(t, err)
	backup := f.codex + setup.BackupSuffix
	require.Equal(t, string(original), string(bRead(t, backup)), "precondition: the first run took the backup")
	edited := append(bRead(t, f.codex), []byte("# edited after the first run\n")...)
	bWrite(t, f.codex, edited, 0o600)

	changed, err := setup.RegisterCodex(f.env, def, setup.DefaultMCPEntry("/other/clodus"))

	require.NoError(t, err)
	assert.Contains(t, changed, f.codex)
	command, _ := bParseClodusTable(t, string(bRead(t, f.codex)))
	assert.Equal(t, "/other/clodus", command)
	assert.Equal(t, string(original), string(bRead(t, backup)), "the first backup is kept")
}

// EN: A merge that yields identical content writes no file and creates no backup.
// RU: Слияние с идентичным результатом не записывает файл и не создает резервную копию.
func TestRegisterCodex_UnchangedConfigCreatesNoBackupAndNoWrite(t *testing.T) {
	old := time.Date(2020, 1, 2, 3, 4, 5, 0, time.UTC)
	entry := setup.DefaultMCPEntry("clodus")

	t.Run("config already holds the table", func(t *testing.T) {
		f := bNewFixture(t)
		merged, err := setup.MergeCodexTOML([]byte("model = \"o3\"\n"), entry)
		require.NoError(t, err)
		bWrite(t, f.codex, merged, 0o600)
		require.NoError(t, os.Chtimes(f.codex, old, old))

		changed, err := setup.RegisterCodex(f.env, bDef(t), entry)

		require.NoError(t, err)
		assert.NotContains(t, changed, f.codex)
		_, bakErr := os.Stat(f.codex + setup.BackupSuffix)
		assert.ErrorIs(t, bakErr, os.ErrNotExist, "no backup for an unchanged config")
		info, err := os.Stat(f.codex)
		require.NoError(t, err)
		assert.True(t, info.ModTime().Equal(old), "the config was rewritten")
		assert.Equal(t, string(merged), string(bRead(t, f.codex)))
	})
	t.Run("rerun after the first run", func(t *testing.T) {
		f := bNewFixture(t)
		def := bDef(t)
		bWrite(t, f.codex, []byte("model = \"o3\"\n"), 0o600)
		_, err := setup.RegisterCodex(f.env, def, entry)
		require.NoError(t, err)
		backup := f.codex + setup.BackupSuffix
		require.NoError(t, os.Remove(backup))
		require.NoError(t, os.Chtimes(f.codex, old, old))
		before := bRead(t, f.codex)

		changed, err := setup.RegisterCodex(f.env, def, entry)

		require.NoError(t, err)
		assert.Empty(t, changed)
		_, bakErr := os.Stat(backup)
		assert.ErrorIs(t, bakErr, os.ErrNotExist, "the rerun creates no backup")
		info, err := os.Stat(f.codex)
		require.NoError(t, err)
		assert.True(t, info.ModTime().Equal(old), "the config was rewritten")
		assert.Equal(t, string(before), string(bRead(t, f.codex)))
	})
}

// EN: When the backup cannot be written the apply stops with an error and the config is untouched.
// RU: Когда резервную копию записать нельзя, применение прекращается с ошибкой, а конфигурация не затронута.
func TestRegisterCodex_BackupFailureLeavesConfigUntouched(t *testing.T) {
	f := bNewFixture(t)
	// EN: the backup name is the config name plus the suffix; a config name of 250 characters makes it longer than the
	// EN: 255 characters a file name may have, so the backup cannot be created while the config itself exists.
	// RU: имя копии - имя конфигурации плюс суффикс; имя конфигурации из 250 символов делает его длиннее допустимых
	// RU: 255 символов имени файла, поэтому копию создать нельзя, хотя сама конфигурация существует.
	f.env.CodexConfig = filepath.Join(filepath.Dir(f.codex), strings.Repeat("a", 250)+".toml")
	original := []byte("model = \"o3\"\n")
	bWrite(t, f.env.CodexConfig, original, 0o600)
	old := time.Date(2020, 1, 2, 3, 4, 5, 0, time.UTC)
	require.NoError(t, os.Chtimes(f.env.CodexConfig, old, old))

	_, err := setup.RegisterCodex(f.env, bDef(t), setup.DefaultMCPEntry("clodus"))

	bRealError(t, err)
	assert.Contains(t, strings.ToLower(err.Error()), "backup")
	assert.Equal(t, string(original), string(bRead(t, f.env.CodexConfig)))
	info, statErr := os.Stat(f.env.CodexConfig)
	require.NoError(t, statErr)
	assert.True(t, info.ModTime().Equal(old), "the config was touched")
	entries, derr := os.ReadDir(filepath.Dir(f.env.CodexConfig))
	require.NoError(t, derr)
	assert.Len(t, entries, 1, "no temporary or backup file is left next to the config")
}
